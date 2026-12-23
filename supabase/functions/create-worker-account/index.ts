import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

type AuthUser = {
  id: string;
  email?: string | null;
  phone?: string | null;
  user_metadata?: Record<string, unknown>;
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function validEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return null;
  return email;
}

function normalizePhone(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let phone = value.trim().replace(/[\s().-]/g, '');
  if (/^0\d{9}$/.test(phone)) phone = '+94' + phone.slice(1);
  if (/^94\d{9}$/.test(phone)) phone = '+' + phone;
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : null;
}

async function findExistingAuthUsers(
  admin: ReturnType<typeof createClient>,
  oldPhone: unknown,
  targetEmail: string,
): Promise<{ phoneMatch: AuthUser | null; emailMatch: AuthUser | null }> {
  const phone = normalizePhone(oldPhone);
  let phoneMatch: AuthUser | null = null;
  let emailMatch: AuthUser | null = null;
  const perPage = 1000;

  // Auth Admin listUsers is paginated. The employee's old phone is used only
  // to identify that same legacy worker account; it is never used as a login.
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) throw new Error(`Auth account search failed: ${error.message}`);
    for (const candidate of data.users as AuthUser[]) {
      if (!emailMatch && candidate.email?.trim().toLowerCase() === targetEmail) emailMatch = candidate;
      if (!phoneMatch && phone && normalizePhone(candidate.phone) === phone) phoneMatch = candidate;
    }
    if ((phoneMatch && emailMatch) || data.users.length < perPage) break;
  }
  return { phoneMatch, emailMatch };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);

  try {
    const url = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !anonKey || !serviceKey) {
      console.error('Missing required Supabase Edge Function secrets', {
        hasUrl: !!url, hasAnonKey: !!anonKey, hasServiceRoleKey: !!serviceKey,
      });
      return reply({ error: 'Server configuration incomplete', details: 'Check SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY Edge Function secrets.' }, 500);
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return reply({ error: 'Authorization header missing' }, 401);
    const caller = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authHeader } },
    });
    const { data: authData, error: authError } = await caller.auth.getUser();
    if (authError || !authData.user) {
      return reply({ error: 'Unauthenticated', details: authError?.message || 'No authenticated user.' }, 401);
    }

    // Use the server-only service role for profile checks and Auth Admin actions.
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: adminProfile, error: profileLookupError } = await admin
      .from('profiles').select('role,active').eq('id', authData.user.id).maybeSingle();
    if (profileLookupError) {
      console.error('ADMIN_PROFILE_LOOKUP_FAILED', profileLookupError);
      return reply({ error: 'Could not verify admin profile', details: profileLookupError.message, code: profileLookupError.code,
        hint: 'Run WORKER_EMAIL_LOGIN_MIGRATION.sql in the MICOMATE central project.' }, 500);
    }
    if (!adminProfile || adminProfile.active !== true || adminProfile.role !== 'admin') {
      return reply({ error: 'Admin access required' }, 403);
    }

    let body: { employee_id?: string; email?: string; password?: string };
    try { body = await req.json(); }
    catch { return reply({ error: 'Invalid JSON request' }, 400); }

    const employeeId = typeof body.employee_id === 'string' ? body.employee_id.trim() : '';
    const email = validEmail(body.email);
    const password = body.password;
    if (!employeeId || !email) return reply({ error: 'A valid employee ID and email address are required' }, 400);
    if (typeof password !== 'string' || password.length < 8) return reply({ error: 'Password must contain at least 8 characters' }, 400);

    const { data: employee, error: employeeError } = await admin.from('mimo_employees')
      .select('id,full_name,active,auth_user_id,phone,email').eq('id', employeeId).maybeSingle();
    if (employeeError) return reply({ error: 'Employee lookup failed', details: employeeError.message, code: employeeError.code }, 500);
    if (!employee) return reply({ error: 'Employee not found' }, 404);
    if (employee.active !== true) return reply({ error: 'This employee is inactive' }, 403);

    const { data: duplicateEmployee, error: duplicateEmployeeError } = await admin.from('mimo_employees')
      .select('id,full_name').eq('email', email).neq('id', employeeId).limit(1).maybeSingle();
    if (duplicateEmployeeError) return reply({ error: 'Could not check worker email uniqueness', details: duplicateEmployeeError.message, code: duplicateEmployeeError.code }, 500);
    if (duplicateEmployee) return reply({ error: 'This email address is already assigned to another employee', details: duplicateEmployee.full_name }, 409);

    const matches = await findExistingAuthUsers(admin, employee.phone, email);
    if (matches.phoneMatch && matches.emailMatch && matches.phoneMatch.id !== matches.emailMatch.id) {
      return reply({ error: 'The employee phone and entered email belong to two different Auth accounts. No account was changed. Ask the administrator to review both accounts.' }, 409);
    }

    let authUserId: string | null = employee.auth_user_id || null;
    let createdNew = false;
    let reusedLegacyPhoneAccount = false;

    if (!authUserId) {
      if (matches.phoneMatch) {
        authUserId = matches.phoneMatch.id;
        reusedLegacyPhoneAccount = true;
      } else if (matches.emailMatch) {
        // Reuse an existing email Auth user only if it is already clearly a
        // worker account or was previously recorded on this same employee.
        const { data: existingProfile, error: existingProfileError } = await admin.from('profiles')
          .select('role,active').eq('id', matches.emailMatch.id).maybeSingle();
        if (existingProfileError) return reply({ error: 'Could not verify existing email account', details: existingProfileError.message, code: existingProfileError.code }, 500);
        if (existingProfile?.role === 'admin') return reply({ error: 'This email belongs to an administrator account and cannot be assigned to a worker' }, 409);
        const knownWorker = existingProfile?.role === 'worker' || matches.emailMatch.user_metadata?.worker === true ||
          (typeof employee.email === 'string' && employee.email.trim().toLowerCase() === email);
        if (!knownWorker) return reply({ error: 'This email is already registered to another account. Use a new worker email or link the original worker account first.' }, 409);
        authUserId = matches.emailMatch.id;
      }
    }

    if (authUserId) {
      if (authUserId === authData.user.id) {
        return reply({ error: 'Refusing to reuse the current administrator account for a worker' }, 409);
      }

      const { data: linkedProfile, error: linkedProfileError } = await admin.from('profiles')
        .select('role').eq('id', authUserId).maybeSingle();
      if (linkedProfileError) return reply({ error: 'Could not verify existing account role', details: linkedProfileError.message, code: linkedProfileError.code }, 500);
      if (linkedProfile?.role === 'admin') return reply({ error: 'This account belongs to an administrator and cannot be assigned to a worker' }, 409);
      if (linkedProfile?.role && linkedProfile.role !== 'worker') return reply({ error: 'This Auth account has a non-worker role and cannot be reassigned' }, 409);

      const { data: otherEmployee, error: ownershipError } = await admin.from('mimo_employees')
        .select('id,full_name').eq('auth_user_id', authUserId).neq('id', employeeId).limit(1).maybeSingle();
      if (ownershipError) return reply({ error: 'Could not verify account ownership', details: ownershipError.message, code: ownershipError.code }, 500);
      if (otherEmployee) return reply({ error: 'This Auth account is already linked to another employee', details: otherEmployee.full_name }, 409);

      const { data: updated, error: updateError } = await admin.auth.admin.updateUserById(authUserId, {
        email,
        email_confirm: true,
        password,
        user_metadata: { full_name: employee.full_name, worker: true },
      });
      if (updateError) return reply({ error: 'Existing worker account update failed', details: updateError.message, code: (updateError as { code?: string }).code }, 400);
      authUserId = updated.user.id;
    } else {
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        email_confirm: true,
        password,
        user_metadata: { full_name: employee.full_name, worker: true },
      });
      if (createError || !created.user) {
        console.error('AUTH_CREATE_ERROR', createError);
        return reply({ error: 'Worker account creation failed', details: createError?.message || 'No Auth user returned', code: (createError as { code?: string } | null)?.code }, 400);
      }
      authUserId = created.user.id;
      createdNew = true;
    }

    const { error: saveProfileError } = await admin.from('profiles').upsert({
      id: authUserId,
      full_name: employee.full_name,
      role: 'worker',
      active: true,
    }, { onConflict: 'id' });
    if (saveProfileError) {
      console.error('WORKER_PROFILE_SAVE_ERROR', saveProfileError);
      if (createdNew && authUserId) await admin.auth.admin.deleteUser(authUserId);
      return reply({ error: 'Worker profile save failed', details: saveProfileError.message, code: saveProfileError.code }, 500);
    }

    const { error: linkError } = await admin.from('mimo_employees').update({
      auth_user_id: authUserId,
      email,
    }).eq('id', employeeId);
    if (linkError) {
      console.error('WORKER_EMPLOYEE_LINK_ERROR', linkError);
      if (createdNew && authUserId) {
        await admin.from('profiles').delete().eq('id', authUserId);
        await admin.auth.admin.deleteUser(authUserId);
      }
      return reply({ error: 'Could not link worker account to employee', details: linkError.message, code: linkError.code }, 500);
    }

    console.log('WORKER_EMAIL_ACCOUNT_LINKED', {
      employeeId,
      authUserId,
      reusedExistingAccount: !!employee.auth_user_id || reusedLegacyPhoneAccount || !!matches.emailMatch,
    });
    return reply({
      success: true,
      employee_id: employeeId,
      auth_user_id: authUserId,
      email,
      login_method: 'email_and_password',
      message: 'Worker can sign in using email address and password.',
    });
  } catch (error) {
    console.error('CREATE_WORKER_ACCOUNT_UNEXPECTED_ERROR', error);
    return reply({ error: 'Unexpected server error', details: error instanceof Error ? error.message : String(error) }, 500);
  }
});
