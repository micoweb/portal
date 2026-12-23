import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, 'Content-Type': 'application/json' },
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);

  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return reply({ error: 'Missing authorization' }, 401);

    const caller = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
    const { data: { user: adminUser }, error: userError } = await caller.auth.getUser();
    if (userError || !adminUser) return reply({ error: 'Unauthenticated' }, 401);
    const { data: adminProfile } = await caller.from('profiles').select('role,active').eq('id', adminUser.id).maybeSingle();
    if (!adminProfile?.active || adminProfile.role !== 'admin') return reply({ error: 'Admin access required' }, 403);

    const { employee_id, phone, password } = await req.json();
    if (!employee_id || typeof phone !== 'string' || !/^\+[1-9]\d{7,14}$/.test(phone)) return reply({ error: 'Valid employee ID and E.164 phone number are required' }, 400);
    if (typeof password !== 'string' || password.length < 8) return reply({ error: 'Password must contain at least 8 characters' }, 400);

    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: employee, error: employeeError } = await admin.from('mimo_employees').select('id,full_name,active,auth_user_id').eq('id', employee_id).single();
    if (employeeError || !employee || !employee.active) return reply({ error: 'Active employee not found' }, 404);

    let authUserId = employee.auth_user_id as string | null;
    let createdNew = false;
    if (authUserId) {
      const { data: linkedProfile } = await admin.from('profiles').select('role').eq('id', authUserId).maybeSingle();
      if (linkedProfile?.role === 'admin') return reply({ error: 'This employee is linked to an admin account. Refusing to downgrade it.' }, 409);
      const { data, error } = await admin.auth.admin.updateUserById(authUserId, { phone, password, phone_confirm: true, user_metadata: { full_name: employee.full_name, worker: true } });
      if (error) return reply({ error: error.message }, 400);
      authUserId = data.user.id;
    } else {
      const { data, error } = await admin.auth.admin.createUser({ phone, password, phone_confirm: true, user_metadata: { full_name: employee.full_name, worker: true } });
      if (error || !data.user) return reply({ error: error?.message || 'Could not create worker user' }, 400);
      authUserId = data.user.id;
      createdNew = true;
    }

    const { error: profileError } = await admin.from('profiles').upsert({ id: authUserId, full_name: employee.full_name, role: 'worker', active: true }, { onConflict: 'id' });
    if (profileError) { if (createdNew && authUserId) await admin.auth.admin.deleteUser(authUserId); return reply({ error: `Profile save failed: ${profileError.message}` }, 500); }
    const { error: linkError } = await admin.from('mimo_employees').update({ auth_user_id: authUserId, phone }).eq('id', employee_id);
    if (linkError) { if (createdNew && authUserId) { await admin.from('profiles').delete().eq('id', authUserId); await admin.auth.admin.deleteUser(authUserId); } return reply({ error: `Employee link failed: ${linkError.message}` }, 500); }

    return reply({ success: true, employee_id, auth_user_id: authUserId, phone });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : 'Unexpected error' }, 500);
  }
});
