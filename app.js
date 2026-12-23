/* MICOMATE Central Business OS — central operations plus separately authenticated external catalogue management. */
(() => {
    'use strict';

    const $ = s => document.querySelector(s);
    const cfg = window.MICOMATE_CONFIG || {};
    const money = n => 'Rs. ' + Number(n || 0).toLocaleString('en-LK');
    const today = new Date().toISOString().slice(0, 10);

    const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[c]));

    let central = null, bc = null, tw = null;
    let user = null, profile = null;
    let externalSessions = { bc: false, tw: false };
    let current = 'overview';
    let overviewBusiness = 'all';
    let orderImportSource = 'Books Corner';
    let selectedOrderIds = new Set();
   let inventoryBusiness = 'bc';
let inventoryView = 'website';
let inventorySearch = '';
    let bcSelectedProductIds = new Set();
    let stockSearchQuery = '';
let stockSelectedProductId = '';
let stockRestockQty = 1;
let inventoryItems = { bc: [], tw: [] };
let inventoryMovements = { bc: [], tw: [] };
let stockEditId = null;

let bcStockItems = [];
let bcStockMovements = [];

let bcStockImageFile = null;
let bcStockImagePreviewUrl = null;


    let data = {
        orders: [],
        products: [],
        employees: [],
        websites: [],
        expenses: [],
        attendance: [],
        payrollItems: [],
        payrollPayments: [],
        overtime: [],
        businessSettings: [],
        recipes: [],
        returns: [],
        sourceProducts: { bc: [], tw: [] }
    };

    const labels = {
        overview: 'Overview',
        orders: 'Orders',
        inventory: 'Inventory',
        websites: 'Websites',
        employees: 'Employees',
        attendance: 'Attendance',
        payroll: 'Worker payroll',
        finance: 'Finance',
        reports: 'Reports',
        access: 'Access control',
        settings: 'Settings',
        recipes: 'Package recipes',
        returns: 'Returns',
        worker: 'Worker portal'
    };

    const titles = {
        overview: 'Good morning.',
        orders: 'Orders overview.',
        inventory: 'Stock & products.',
        websites: 'Your websites.',
        employees: 'Your team.',
        attendance: 'Attendance tracking.',
        payroll: 'Calculate and pay worker salaries.',
        finance: 'Know your numbers.',
        reports: 'Business reports.',
        access: 'People & permissions.',
        settings: 'Portal settings.',
        recipes: 'Package recipes.',
        returns: 'Returns & restocking.',
        worker: 'Worker portal.'
    };

    const descs = {
        overview: 'Live operational view from your MICOMATE workspace.',
        orders: 'Import courier sheets, assign recipes and workers.',
        inventory: 'Central stock ledger. External website catalogues remain separate.',
        websites: 'Independent website databases connected to this workspace.',
        employees: 'Manage workers, codes and payroll reference.',
        attendance: 'Record daily attendance.',
        payroll: 'Monthly payroll from each worker’s orders and worked days.',
        finance: 'Track manually recorded income and expenses.',
        reports: 'Export live central records.',
        access: 'Manage staff roles and permissions.',
        settings: 'Central database and separate website connectors.',
        recipes: 'Save package contents as references to Books Corner stock; assignment never deducts stock.',
        returns: 'Record returned items and optional restocking.',
        worker: 'Find assigned parcels using a worker code.'
    };

    const eyebrow = {
        overview: 'YOUR BUSINESS AT A GLANCE',
        orders: 'ORDER MANAGEMENT',
        inventory: 'INVENTORY CONTROL',
        websites: 'CONNECTED BUSINESSES',
        employees: 'TEAM MANAGEMENT',
        attendance: 'WORKFORCE TRACKING',
        payroll: 'WORKER PAYROLL & PAYMENTS',
        finance: 'INCOME & EXPENSES',
        reports: 'INSIGHTS & EXPORTS',
        access: 'SECURITY & PERMISSIONS',
        settings: 'CONFIGURATION',
        recipes: 'FIXED PACKAGE BUILDER',
        returns: 'RETURN MANAGEMENT',
        worker: 'WAYBILL VERIFICATION'
    };

    function toast(m) {
        const t = $('#toast');
        if (!t) return;
        t.textContent = m;
        t.classList.add('show');
        setTimeout(() => t.classList.remove('show'), 3200);
    }

    function pill(s) {
        const c = ['Completed', 'Active', 'Present', 'Connected', 'Deducted'].includes(s)
            ? 'green'
            : ['Pending', 'Low stock', 'Needs setup'].includes(s)
                ? 'orange'
                : ['Cancelled', 'Absent', 'Error'].includes(s)
                    ? 'red'
                    : 'blue';

        return `<span class="pill ${c}">${esc(s)}</span>`;
    }

    function setBusy(b, t = 'Please wait…') {
        const x = $('#loginButton');
        if (x) {
            x.disabled = b;
            x.textContent = t;
        }
    }

    function showLogin(msg = '') {
        $('#loginGate').hidden = false;
        $('#appShell').hidden = true;
        $('#loginMessage').textContent = msg;
    }

    function showApp() {
        $('#loginGate').hidden = true;
        $('#appShell').hidden = false;

        $('#profileName').textContent = profile?.full_name || user.email || user.phone || 'Worker';
        $('#profileRole').textContent = profile?.role || 'Staff';
        document.querySelectorAll('.nav-item').forEach(b=>{b.hidden=profile?.role==='worker' && b.dataset.page!=='worker';});
        const hotbar=$('.quick-hotbar');if(hotbar)hotbar.hidden=profile?.role==='worker';
        if(profile?.role==='worker')current='worker';else if(current==='worker')current='overview';
        document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.page===current));
        $('#pageCrumb').textContent=labels[current];$('#pageTitle').textContent=titles[current];$('#pageDesc').textContent=descs[current];$('#eyebrow').textContent=eyebrow[current];
        $('#profileAvatar').textContent = (profile?.full_name || user.email || user.phone || 'WK').slice(0, 2).toUpperCase();

        $('#connectionState').classList.add('connected');
        $('#connectionState').innerHTML = '<span></span> MICOMATE live';
    }

    function previewBCStockImage(file) {
    if (!file) return;

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];

    if (!allowed.includes(file.type)) {
        toast('Please select JPG, PNG or WebP image.');
        return;
    }

    if (file.size > 1024 * 1024) {
        toast('Image must be smaller than 1 MB.');
        return;
    }

    bcStockImageFile = file;

    if (bcStockImagePreviewUrl) {
        URL.revokeObjectURL(bcStockImagePreviewUrl);
    }

    bcStockImagePreviewUrl = URL.createObjectURL(file);

    const preview = document.getElementById('bcStockImagePreview');
    const placeholder = document.getElementById('bcStockImagePlaceholder');

    if (preview) {
        preview.src = bcStockImagePreviewUrl;
        preview.style.display = 'block';
    }

    if (placeholder) {
        placeholder.style.display = 'none';
    }
}

function dropBCStockImage(event) {
    event.preventDefault();

    const file = event.dataTransfer?.files?.[0];

    if (file) previewBCStockImage(file);

    event.currentTarget.classList.remove('drag-over');
}

function uploadBCStockImageOnClick(event) {
    event.preventDefault();
    document.getElementById('bcStockImageInput')?.click();
}

async function uploadBCStockImage(oldUrl = null) {
    if (!bcStockImageFile) return oldUrl;

    const file = bcStockImageFile;
    const extension = file.type === 'image/png'
        ? 'png'
        : file.type === 'image/webp'
            ? 'webp'
            : 'jpg';

    const fileName = `stock-${Date.now()}-${Math.random()
        .toString(36).slice(2)}.${extension}`;

    const filePath = `items/${fileName}`;

    const { data: uploaded, error } = await central.storage
        .from('stock-images')
        .upload(filePath, file, {
            contentType: file.type,
            cacheControl: '31536000',
            upsert: false
        });

    if (error) throw error;

    const { data: publicData } = central.storage
        .from('stock-images')
        .getPublicUrl(uploaded.path);

    return publicData.publicUrl;
}

    async function authSession() {
        const { data: d, error } = await central.auth.getSession();

        if (error) throw error;

        if (!d.session) {
            showLogin();
            return;
        }

        user = d.session.user;

        await loadProfile();

        if (!profile || !profile.active) {
            await central.auth.signOut();
            showLogin('No active MICOMATE profile found. Ask the project owner to add your account.');
            return;
        }

        showApp();
        await refreshAll();
    }

    async function loadProfile() {
        const { data: d, error } = await central
            .from('profiles')
            .select('*')
            .eq('id', user.id)
            .maybeSingle();

        if (error) throw error;
        profile = d;
    }

    async function signIn(e) {
        e.preventDefault();

        setBusy(true, 'Signing in…');

        try {
            const loginEmail = $('#loginEmail').value.trim().toLowerCase();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(loginEmail)) {
                throw new Error('Enter a valid email address.');
            }
            const { data: d, error } = await central.auth.signInWithPassword({
                email: loginEmail,
                password: $('#loginPassword').value,
            });

            if (error) throw error;

            user = d.user;

            await loadProfile();

            if (!profile || !profile.active) {
                await central.auth.signOut();
                throw new Error('No active MICOMATE profile exists for this account.');
            }

            showApp();
            await refreshAll();

        } catch (err) {
            $('#loginMessage').textContent = err.message;
        } finally {
            setBusy(false, 'Sign in securely');
        }
    }

    async function signOut() {
        await central.auth.signOut();
        user = null;
        profile = null;
        showLogin('Signed out.');
    }

    async function loadBooksCornerStock() {
    if (!central) return;

    const [items, movements] = await Promise.all([
        central.from('bc_stock_items')
            .select('*')
            .eq('is_active', true)
            .order('name'),

        central.from('bc_stock_movements')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(200)
    ]);

    if (items.error) throw items.error;
    if (movements.error) throw movements.error;

    bcStockItems = items.data || [];
    bcStockMovements = movements.data || [];
}

    async function rows(table, order = 'created_at') {
        const q = central.from(table).select('*');
        const r = order ? q.order(order, { ascending: false }) : q;

        const { data: d, error } = await r;

        if (error) throw error;
        return d || [];
    }

    async function refreshAll() {
        try {
            const [
                orders,
                products,
                employees,
                websites,
                expenses,
                attendance,
                recipes,
                recipeItems,
                returns,
                payrollItems,
                overtime,
                businessSettings,
                payrollPayments
            ] = await Promise.all([
                rows('mimo_orders'),
                (profile?.role==='worker'?Promise.resolve([]):rows('mimo_products', 'name')),
                (profile?.role==='worker' ? rows('mimo_worker_profile', 'full_name') : (async()=>{const r=await central.rpc('mimo_admin_employees');if(r.error)throw r.error;return r.data||[];})()),
                (profile?.role==='worker'?Promise.resolve([]):rows('mimo_websites', 'name')),
                (profile?.role==='worker'?Promise.resolve([]):rows('mimo_expenses')),
                rows('mimo_attendance'),
                rows('mimo_package_recipes'),
                rows('mimo_recipe_items', null),
                (profile?.role==='worker'?Promise.resolve([]):rows('mimo_returns')),
                (profile?.role==='worker' ? rows('mimo_worker_payroll', 'month_start') : (async()=>{const r=await central.rpc('mimo_admin_payroll_items');if(r.error)throw r.error;return r.data||[];})()),
                rows('mimo_overtime', 'overtime_date'),
                (profile?.role==='worker'?Promise.resolve([]):rows('mimo_business_settings', 'business_code')),
                rows('mimo_payroll_payments', 'payment_date')
            ]);

            recipes.forEach(r => {
                r.items = recipeItems.filter(i => i.recipe_id === r.id);
            });

            Object.assign(data, {
                orders,
                products,
                employees,
                websites,
                expenses,
                attendance,
                payrollItems,
                overtime,
                businessSettings,
                payrollPayments,
                recipes,
                returns
            });

            if (profile?.role !== 'worker') {
                await Promise.all([loadSource('bc'),loadSource('tw'),loadBooksCornerStock()]);
                await loadMicomateStock();
            }
            recipes.forEach(r => { r.items = (r.items || []).map(i => ({...i, stock_item: bcStockItems.find(p => String(p.id) === String(i.stock_item_id)) || null})); });
            render();

        } catch (e) {
            toast('Database load: ' + e.message);
            render();
        }
    }

    async function loadSource(id) {
        const c = id === 'bc' ? bc : tw;

        if (!c || !externalSessions[id]) return;

        try {
            const { data: d, error } = await c
                .from('products')
                .select('*')
                .limit(1000);

            if (error) throw error;

            data.sourceProducts[id] = (d || []).map(p => ({
                id: p.id,
                name_en: p.name_en || '',
                name_si: p.name_si || '',
                name: p.name_en || p.name || p.name_si || 'Unnamed product',
                nameSi: p.name_si || '',
                category: p.category || '—',
                price: Number(p.price || 0),
                old_price: p.old_price ?? null,
                stock: p.stock === undefined || p.stock === null
                    ? null
                    : Number(p.stock),
                active: p.is_active ?? true,
                image: p.image || p.image_url || '',
                image_url: p.image_url || '',
                slug: p.slug || '',
                description: p.description || '',
                featured: !!p.featured,
                is_active: p.is_active,
                source: id === 'bc' ? 'Books Corner' : 'Tecwise'
            }));

        } catch (e) {
            console.warn(id + ' products read:', e.message);
            data.sourceProducts[id] = [];
        }
    }

    async function loadMicomateStock() {
    if (!central) return;

    const configs = {
        bc: {
            items: 'bc_stock_items',
            movements: 'bc_stock_movements'
        },
        tw: {
            items: 'tw_stock_items',
            movements: 'tw_stock_movements'
        }
    };

    for (const id of ['bc']) {
        const cfg = configs[id];

        const [itemsResult, movementsResult] = await Promise.all([
            central.from(cfg.items)
                .select('*')
                .eq('is_active', true)
                .order('name'),

            central.from(cfg.movements)
                .select('*')
                .order('created_at', { ascending: false })
                .limit(200)
        ]);

        if (itemsResult.error) throw itemsResult.error;
        if (movementsResult.error) throw movementsResult.error;

        inventoryItems[id] = itemsResult.data || [];
        inventoryMovements[id] = movementsResult.data || [];
    }
}

    function nav(name) {
        current = name;

        document.querySelectorAll('.nav-item').forEach(b => {
            b.classList.toggle('active', b.dataset.page === name);
        });

        $('#pageCrumb').textContent = labels[name];
        $('#pageTitle').textContent = titles[name];
        $('#pageDesc').textContent = descs[name];
        $('#eyebrow').textContent = eyebrow[name];

        render();

        $('#sidebar').classList.remove('open');
    }

    function stat(label, value, foot) {
        return `
            <div class="stat-card">
                <div class="stat-top">${label}</div>
                <div class="stat-value">${value}</div>
                <div class="stat-foot">${foot}</div>
            </div>
        `;
    }

    function panel(title, desc, body, action = '') {
        return `
            <div class="panel">
                <div class="panel-head">
                    <div>
                        <h3>${title}</h3>
                        <p>${desc}</p>
                    </div>
                    ${action}
                </div>
                ${body}
            </div>
        `;
    }

    function table(headers, body) {
        return `
            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr>
                    </thead>
                    <tbody>
                        ${body || `<tr><td colspan="${headers.length}" class="empty">No records found.</td></tr>`}
                    </tbody>
                </table>
            </div>
        `;
    }

    function overview() {
        const pending = data.orders.length;
        const stock = bcStockItems.filter(p => Number(p.quantity) <= Number(p.min_stock)).length;
        const exp = data.expenses.reduce((a, x) => a + Number(x.amount || 0), 0);
        const sourceCount =
            data.sourceProducts.bc.length + data.sourceProducts.tw.length;
        const monthNow=new Date().toISOString().slice(0,7);
        const scopedOrders=()=>data.orders.filter(o=>overviewBusiness==='all'||o.source===(overviewBusiness==='bc'?'Books Corner':'Tecwise'));
        const scopedExpenses=()=>data.expenses.filter(e=>overviewBusiness==='all'||e.website_code===(overviewBusiness==='bc'?'BC':'TW'));
        const monthSales=scopedOrders().filter(o=>String(o.created_at||'').slice(0,7)===monthNow&&o.recipe_id).reduce((a,o)=>a+Number(data.recipes.find(r=>r.id===o.recipe_id)?.selling_price||0),0);
        const monthExpense=scopedExpenses().filter(e=>String(e.expense_date||'').slice(0,7)===monthNow).reduce((a,e)=>a+Number(e.amount||0),0);
        const monthOperating=scopedExpenses().filter(e=>String(e.expense_date||'').slice(0,7)===monthNow&&String(e.category).toLowerCase()!=='stock purchase').reduce((a,e)=>a+Number(e.amount||0),0);
        const monthCOGS=scopedOrders().filter(o=>String(o.created_at||'').slice(0,7)===monthNow&&o.recipe_id).reduce((sum,o)=>sum+((data.recipes.find(r=>r.id===o.recipe_id)?.items||[]).reduce((v,i)=>v+Number(i.quantity||0)*Number(i.stock_item?.cost_price||0),0)),0);
        const monthProfit=monthSales-monthOperating-monthCOGS;

        return `
            <div class="grid stats">
                ${stat('Central orders', pending, 'Imported and manually entered')}
                ${stat('Central stock items', bcStockItems.length, 'Books Corner stock ledger')}
                ${stat('Low stock alerts', stock, stock ? 'Review stock levels' : 'No low stock alerts')}
                ${stat('Website catalogue items', sourceCount, 'Separate connected catalogues')}
                ${stat('Orders this month', scopedOrders().filter(o=>String(o.created_at||'').slice(0,7)===monthNow).length, 'Orders created this month')}
                ${stat('This month sales', money(monthSales), 'Assigned package recipes only')}
                ${stat('This month expenses', money(monthExpense), 'Recorded cash expenses')}
                ${stat('Estimated net profit', money(monthProfit), 'Sales less recipe costs and operating expenses')}
            </div>

            <div class="grid overview-grid">
                ${panel(
            'Recent orders',
            'Latest courier/import records',
            table(
                ['WAYBILL', 'CUSTOMER', 'SOURCE', 'COD', 'WORKER', 'PACKAGE'],
                data.orders.slice(0, 6).map(o => `
                            <tr>
                                <td class="strong">${esc(o.waybill_number || o.order_no || '—')}</td>
                                <td>${esc(o.customer_name || '—')}</td>
                                <td>${esc(o.source)}</td>
                                <td>${money(o.cod)}</td>
                                <td>${esc(o.worker_code || '—')}</td>
                                <td>${esc(data.recipes.find(r => r.id === o.recipe_id)?.name || 'Not assigned')}</td>
                            </tr>
                        `).join('')
            )
        )}

                ${panel('Monthly business performance','Estimated profit uses assigned recipe prices, recipe item costs and non-stock operating expenses.',`<div class="toolbar"><select id="overviewBusinessFilter" class="filter"><option value="all" ${overviewBusiness==='all'?'selected':''}>All businesses</option><option value="bc" ${overviewBusiness==='bc'?'selected':''}>Books Corner</option><option value="tw" ${overviewBusiness==='tw'?'selected':''}>Tecwise</option></select></div><div class="chart-wrap"><canvas id="monthlyPerformanceChart"></canvas></div><div class="chart-wrap" style="margin-top:14px"><canvas id="monthlyProfitChart"></canvas></div>`)}
                ${panel('Monthly order volume','Real order records grouped by month.',`<div class="chart-wrap"><canvas id="monthlyOrdersChart"></canvas></div>`)}
                ${panel('Daily orders this month','Order count by calendar day.',`<div class="chart-wrap"><canvas id="dailyOrdersChart"></canvas></div>`)}
                ${panel(
            'Integration status',
            'Independent Supabase projects',
            `
                        <div class="activity-list">
                            <div class="activity">
                                <div class="activity-icon">B</div>
                                <div>
                                    <b>Books Corner</b>
                                    <small>${data.sourceProducts.bc.length} products readable</small>
                                </div>
                                ${pill(bc ? 'Connected' : 'Needs setup')}
                            </div>

                            <div class="activity">
                                <div class="activity-icon">T</div>
                                <div>
                                    <b>Tecwise</b>
                                    <small>${data.sourceProducts.tw.length} products readable</small>
                                </div>
                                ${pill(tw ? 'Connected' : 'Needs setup')}
                            </div>

                            <div class="activity">
                                <div class="activity-icon">M</div>
                                <div>
                                    <b>MICOMATE central</b>
                                    <small>Authenticated workspace</small>
                                </div>
                                ${pill('Connected')}
                            </div>
                        </div>
                    `
        )}
            </div>
        `;
    }

    function orders() {
        return panel(
            'Courier orders',
            'Excel import uses waybill_number, order_no, customer_name, customer_phone, customer_secondary_phone, customer_address, customer_email, cod, destination_city, weight, description and remark.',
            `
                <div class="toolbar">
                    <input class="search" id="orderSearch" placeholder="Search waybill, customer or worker…">
                    <label class="btn btn-primary" for="excelFile">↑ Import Excel</label>
                    <select id="orderImportSource" class="filter"><option value="Books Corner" ${orderImportSource==='Books Corner'?'selected':''}>Import to Books Corner</option><option value="Tecwise" ${orderImportSource==='Tecwise'?'selected':''}>Import to Tecwise</option><option value="Manual" ${orderImportSource==='Manual'?'selected':''}>Unassigned source</option></select>
                    <input id="excelFile" type="file" accept=".xlsx,.xls,.csv" hidden>
                    <button class="btn btn-light" onclick="openManualOrderForm()">＋ Manual order</button>
                    <button class="btn btn-light" onclick="autoMatchAllOrders()">✦ Auto match recipes</button>
                    <button class="btn btn-light danger-action" onclick="bulkDeleteOrders()">Delete selected (<span id="selectedOrderCount">${selectedOrderIds.size}</span>)</button>
                    <button class="btn btn-light" onclick="exportData('orders')">↓ Export</button>
                </div>

                ${table(
                ['<input type="checkbox" aria-label="Select all orders" onchange="toggleAllOrders(this.checked)" ' + (data.orders.length && data.orders.every(o => selectedOrderIds.has(String(o.id))) ? 'checked' : '') + '>', 'WAYBILL', 'ORDER NO', 'CUSTOMER', 'PHONE', 'CITY', 'COD', 'WORKER CODE', 'PACKAGE', 'STOCK', 'ACTION'],
                data.orders.map(o => `
                        <tr>
                            <td><input type="checkbox" aria-label="Select order ${esc(o.waybill_number || o.order_no || '')}" onchange="toggleOrderSelection('${String(o.id)}',this.checked)" ${selectedOrderIds.has(String(o.id)) ? 'checked' : ''}></td>
                            <td class="strong">${esc(o.waybill_number || '—')}</td>
                            <td>${esc(o.order_no || '—')}</td>
                            <td>${esc(o.customer_name || '—')}</td>
                            <td>${esc(o.customer_phone || '—')}</td>
                            <td>${esc(o.destination_city || '—')}</td>
                            <td>${money(o.cod)}</td>
                            <td>${esc(o.worker_code || '—')}</td>
                            <td>${esc(data.recipes.find(r => r.id === o.recipe_id)?.name || 'Unassigned')}</td>
                            <td>${pill(o.stock_deducted ? 'Deducted' : 'Not deducted')}</td>
                            <td><div class="toolbar"><button class="btn btn-light" onclick="assignOrder('${o.id}')">Assign</button><button class="btn btn-light danger-action" onclick="deleteOrder('${o.id}')">Delete</button></div></td>
                        </tr>
                    `).join('')
            )}
            `
        );
    }

    function stockActionBar(id) {
    const products = data.sourceProducts[id] || [];
    const q = stockSearchQuery.trim().toLowerCase();

    const matches = q
        ? products.filter(p =>
            [p.name, p.name_en, p.name_si, p.category, p.id]
                .filter(Boolean)
                .join(' ')
                .toLowerCase()
                .includes(q)
        ).slice(0, 8)
        : [];

    const selected = products.find(
        p => String(p.id) === String(stockSelectedProductId)
    );

    return `
        <div class="panel" style="margin-bottom:16px">
            <div class="panel-head">
                <div>
                    <h3>Stock Control</h3>
                    <p>Search a product and manage its stock instantly.</p>
                </div>
                ${pill(id === 'tw' ? 'Tecwise' : 'Books Corner')}
            </div>

            <div style="
                display:flex;gap:10px;align-items:center;
                flex-wrap:wrap;background:var(--surface-2,#f5f6fa);
                border:1px solid var(--border,#e5e7eb);
                border-radius:14px;padding:12px">

                <div style="position:relative;flex:1;min-width:220px">
                    <input
                        id="stockProductSearch"
                        type="search"
                        value="${esc(stockSearchQuery)}"
                        placeholder="⌕ Search product name, SKU..."
                        oninput="searchStockProduct(this.value)"
                        autocomplete="off"
                        style="width:100%;min-height:44px"
                    >

                    ${matches.length ? `
                        <div style="
                            position:absolute;top:calc(100% + 6px);
                            left:0;right:0;z-index:100;
                            background:var(--panel,#fff);
                            border:1px solid var(--border,#ddd);
                            border-radius:12px;overflow:hidden;
                            box-shadow:0 10px 30px #0002">
                            ${matches.map(p => `
                                <button type="button"
                                    onclick="chooseStockProduct('${esc(String(p.id))}')"
                                    style="
                                        display:flex;width:100%;padding:12px;
                                        border:0;border-bottom:1px solid var(--border,#eee);
                                        background:transparent;text-align:left;
                                        justify-content:space-between;gap:10px;
                                        cursor:pointer">
                                    <span>
                                        <b>${esc(p.name)}</b>
                                        <small style="display:block;color:var(--muted,#888)">
                                            ${esc(p.category)}
                                        </small>
                                    </span>
                                    <span>Stock: ${p.stock ?? '—'}</span>
                                </button>
                            `).join('')}
                        </div>
                    ` : ''}
                </div>

                <input
                    id="stockRestockQty"
                    type="number"
                    min="1"
                    step="1"
                    value="${stockRestockQty}"
                    oninput="stockRestockQty=Math.max(1,Number(this.value)||1)"
                    aria-label="Restock quantity"
                    placeholder="Qty"
                    style="width:100px;min-height:44px"
                >

                <button class="btn btn-primary"
                    onclick="restockSelectedProduct()"
                    ${!selected || id !== 'tw' ? 'disabled' : ''}>
                    + RESTOCK
                </button>

                <button class="btn btn-light"
                    style="color:#b45309"
                    onclick="markSelectedOutOfStock()"
                    ${!selected || id !== 'tw' ? 'disabled' : ''}>
                    OUT OF STOCK
                </button>
            </div>

            ${selected ? `
                <div style="
                    display:flex;align-items:center;justify-content:space-between;
                    gap:12px;margin-top:14px;padding:12px;
                    border:1px solid var(--border,#eee);border-radius:12px">
                    <div>
                        <b>${esc(selected.name)}</b>
                        <div class="muted" style="font-size:12px">
                            ${esc(selected.category)}
                        </div>
                    </div>
                    <div style="text-align:right">
                        <b style="font-size:20px">${selected.stock ?? '—'}</b>
                        <small style="display:block;color:var(--muted,#888)">Current stock</small>
                    </div>
                </div>
            ` : `
                <p class="muted" style="margin:12px 0 0">
                    Search and select a product to enable stock actions.
                </p>
            `}

            ${id === 'bc' ? `
                <div class="notice" style="margin-top:12px">
                    Books Corner stock field is not configured yet.
                    Stock actions are currently available for Tecwise only.
                </div>
            ` : ''}
        </div>
    `;
}

function searchStockProduct(value) {
    stockSearchQuery = value;
    stockSelectedProductId = '';
    render();
    const input = $('#stockProductSearch');
    if (input) {
        input.focus();
        input.setSelectionRange(value.length, value.length);
    }
}

function chooseStockProduct(id) {
    stockSelectedProductId = String(id);

    const product = (data.sourceProducts[inventoryBusiness] || []).find(
        p => String(p.id) === String(id)
    );

    if (product) stockSearchQuery = product.name;

    render();
}

async function updateSelectedWebsiteStock(newStock, action) {
    const id = inventoryBusiness;

    if (id !== 'tw') {
        return toast('Books Corner stock is not configured.');
    }

    if (!tw || !externalSessions.tw) {
        return toast('Please sign in to Tecwise first.');
    }

    const product = (data.sourceProducts.tw || []).find(
        p => String(p.id) === String(stockSelectedProductId)
    );

    if (!product) return toast('Select a product first.');

    try {
        const { error } = await tw
            .from('products')
            .update({ stock: newStock })
            .eq('id', product.id);

        if (error) throw error;

        await loadSource('tw');

        const updated = (data.sourceProducts.tw || []).find(
            p => String(p.id) === String(product.id)
        );

        stockSearchQuery = updated?.name || product.name;
        stockSelectedProductId = String(product.id);

        render();

        toast(action === 'RESTOCK'
            ? `${product.name}: Stock updated to ${newStock}`
            : `${product.name}: Marked as out of stock`
        );

    } catch (error) {
        toast('Stock update failed: ' + error.message);
    }
}

async function restockSelectedProduct() {
    const qty = Number($('#stockRestockQty')?.value);

    if (!Number.isInteger(qty) || qty <= 0) {
        return toast('Enter a valid restock quantity.');
    }

    const product = (data.sourceProducts.tw || []).find(
        p => String(p.id) === String(stockSelectedProductId)
    );

    if (!product) return toast('Select a product first.');

    const currentStock = Number(product.stock || 0);

    await updateSelectedWebsiteStock(
        currentStock + qty,
        'RESTOCK'
    );
}

async function markSelectedOutOfStock() {
    const product = (data.sourceProducts.tw || []).find(
        p => String(p.id) === String(stockSelectedProductId)
    );

    if (!product) return toast('Select a product first.');

    if (!confirm(
        `Mark "${product.name}" as OUT OF STOCK?`
    )) return;

    await updateSelectedWebsiteStock(0, 'OUT');
}

function inventory() {
    const id = inventoryBusiness;
    const isBC = id === 'bc';

    const items = isBC
        ? bcStockItems
        : data.sourceProducts.tw;

    const movements = bcStockMovements;
    const businessName = isBC ? 'Books Corner' : 'Tecwise';

    const connected = isBC || externalSessions.tw;

    const q = inventorySearch.trim().toLowerCase();

    const filtered = items.filter(p =>
        !q || [
            p.name,
            p.name_en,
            p.name_si,
            p.category,
            p.sku,
            p.id
        ].filter(Boolean).join(' ').toLowerCase().includes(q)
    );

    const totalQty = items.reduce(
        (sum, p) => sum + Number(isBC ? p.quantity : p.stock || 0),
        0
    );

    const lowStock = isBC
        ? items.filter(p => Number(p.quantity) <= Number(p.min_stock)).length
        : items.filter(p => p.stock !== null && Number(p.stock) <= 5).length;

    const rowsHtml = filtered.map(p => {
        const qty = isBC ? Number(p.quantity) : p.stock;

        const image = isBC ? p.image_url : (p.image || p.image_url);

        return `
            <tr>
                <td>
                    ${image
                        ? `<img src="${esc(image)}"
                            style="width:44px;height:44px;object-fit:contain;border-radius:8px">`
                        : '—'}
                </td>

                <td class="strong">
                    ${esc(p.name || p.name_en || 'Unnamed product')}
                    ${p.name_si ? `<small>${esc(p.name_si)}</small>` : ''}
                </td>

                <td>${esc(p.category || '—')}</td>

                <td>${money(isBC ? p.selling_price : p.price)}</td>

                <td>
                    ${qty === null ? 'Not tracked' : `<b>${qty}</b>`}
                </td>

                <td>
                    ${isBC
                        ? Number(qty) <= Number(p.min_stock)
                            ? pill('Low stock')
                            : pill('In stock')
                        : qty === null
                            ? pill('Not tracked')
                            : Number(qty) <= 5
                                ? pill('Low stock')
                                : pill('In stock')
                    }
                </td>

                <td>
                    ${isBC ? `
                        <div class="toolbar">
                            <button class="btn btn-light"
                                onclick="openBCStockForm('${p.id}')">Edit</button>

                            <button class="btn btn-light"
                                onclick="restockBCItem('${p.id}')">Restock</button>

                            <button class="btn btn-light"
                                onclick="outOfStockBCItem('${p.id}')">Out of stock</button>

                            <button class="btn btn-light"
                                onclick="deleteBCStockItem('${p.id}')">Delete</button>
                        </div>
                    ` : `
                        <div class="toolbar">
                            ${qty !== null ? `
                                <button class="btn btn-light"
                                    onclick="updateWebsiteStock('tw','${p.id}')">
                                    Update stock
                                </button>
                            ` : ''}

                            <button class="btn btn-light"
                                onclick="externalEdit('tw','${String(p.id)}')">
                                Edit product
                            </button>
                        </div>
                    `}
                </td>
            </tr>
        `;
    }).join('');

    const historyRows = movements.map(m => {
        const product = bcStockItems.find(
            p => String(p.id) === String(m.item_id)
        );

        return `
            <tr>
                <td>${new Date(m.created_at).toLocaleString()}</td>
                <td>${esc(product?.name || 'Inactive item')}</td>
                <td>${esc(m.movement_type)}</td>
                <td>${Number(m.quantity_change) > 0 ? '+' : ''}${m.quantity_change}</td>
                <td>${m.quantity_before} → ${m.quantity_after}</td>
                <td>${money(m.unit_cost)}</td>
                <td>${esc(m.note || '')}</td>
                <td>${esc(m.reference_no || '—')}</td>
            </tr>
        `;
    }).join('');

    return `
        <div class="panel">
            <div class="panel-head">
                <div>
                    <h3>Select business</h3>
                    <p>Books Corner uses MICOMATE stock. Tecwise uses its website stock.</p>
                </div>
            </div>

            <div class="toolbar">
                <button class="btn ${isBC ? 'btn-primary' : 'btn-light'}"
                    onclick="selectInventoryBusiness('bc')">
                    Books Corner
                </button>

                <button class="btn ${!isBC ? 'btn-primary' : 'btn-light'}"
                    onclick="selectInventoryBusiness('tw')">
                    Tecwise
                </button>
            </div>
        </div>

        ${!connected ? `
            <div class="panel">
                <div class="notice">
                    Sign in using the existing Tecwise admin account
                    to access its website stock.
                </div>

                <button class="btn btn-primary"
                    onclick="externalLogin('tw')">
                    Sign in to Tecwise
                </button>
            </div>
        ` : `
            <div class="grid stats">
                ${stat('Products', items.length, businessName)}
                ${stat('Total stock quantity', totalQty, 'Current quantity')}
                ${stat('Low stock items', lowStock, 'Review stock levels')}
            </div>

            <div class="panel">
                <div class="panel-head">
                    <div>
                        <h3>${businessName} Stock</h3>
                        <p>${isBC
                            ? 'Managed separately in MICOMATE database'
                            : 'Live stock from Tecwise website database'}
                        </p>
                    </div>
                    ${pill(isBC ? 'MICOMATE Stock' : 'Website Stock')}
                </div>

                <div class="toolbar">
                    <input type="search"
                        placeholder="Search products..."
                        value="${esc(inventorySearch)}"
                        oninput="searchInventory(this.value)"
                        style="flex:1;min-width:200px">

                    ${isBC ? `
                        <button class="btn btn-primary"
                            onclick="openBCStockForm()">
                            ＋ Add stock item
                        </button>

                        <button class="btn btn-light"
                            onclick="refreshStock()">
                            Refresh
                        </button>
                    ` : `
                        <button class="btn btn-primary"
                            onclick="externalAdd('tw')">
                            ＋ Add website product
                        </button>

                        <button class="btn btn-light"
                            onclick="refreshTecwiseStock()">
                            Refresh
                        </button>
                    `}
                </div>

                ${isBC ? `
                    <div class="toolbar">
                        <button class="btn ${inventoryView === 'items' ? 'btn-primary' : 'btn-light'}"
                            onclick="selectInventoryView('items')">
                            Stock Items
                        </button>

                        <button class="btn ${inventoryView === 'history' ? 'btn-primary' : 'btn-light'}"
                            onclick="selectInventoryView('history')">
                            Stock History
                        </button>
                    </div>
                ` : `
                    <div class="notice">
                        Tecwise stock quantities are read and updated directly
                        in the existing Tecwise website products table.
                    </div>
                `}

                ${isBC && inventoryView === 'history'
                    ? table(
                        ['DATE', 'PRODUCT', 'TYPE', 'CHANGE',
                         'BEFORE → AFTER', 'UNIT COST', 'NOTE', 'REFERENCE'],
                        historyRows
                    )
                    : table(
                        ['IMAGE', 'PRODUCT', 'CATEGORY', 'PRICE',
                         'STOCK', 'STATUS', 'ACTIONS'],
                        rowsHtml
                    )
                }
            </div>
        `}
    `;
}

function openBCStockForm(itemId = null) {
    // Stock form state is independent from Package Recipes.
    bcStockImageFile = null;
    if (bcStockImagePreviewUrl) {
        URL.revokeObjectURL(bcStockImagePreviewUrl);
        bcStockImagePreviewUrl = null;
    }

    stockEditId = itemId;

    const old = itemId
        ? bcStockItems.find(p => String(p.id) === String(itemId))
        : null;

    if (itemId && !old) return toast('Item not found.');

    $('#modalEyebrow').textContent = 'BOOKS CORNER STOCK';
    $('#modalTitle').textContent = old ? 'Edit stock item' : 'Add stock item';

    $('#modalBody').innerHTML = `
        <div class="form-grid">
            <div class="field full">
                <label>PRODUCT NAME</label>
                <input id="bcStockName" value="${esc(old?.name || '')}">
            </div>

            <div class="field">
                <label>SKU</label>
                <input id="bcStockSku" value="${esc(old?.sku || '')}">
            </div>

            <div class="field">
                <label>CATEGORY</label>
                <input id="bcStockCategory" value="${esc(old?.category || '')}">
            </div>

            <div class="field">
                <label>COST PRICE</label>
                <input id="bcStockCost" type="number" min="0" step="0.01"
                    value="${old?.cost_price ?? 0}">
            </div>

            <div class="field">
                <label>SELLING PRICE</label>
                <input id="bcStockSelling" type="number" min="0" step="0.01"
                    value="${old?.selling_price ?? 0}">
            </div>

            ${old ? '' : `
                <div class="field">
                    <label>OPENING QUANTITY</label>
                    <input id="bcStockQty" type="number" min="0" step="1" value="0">
                </div>
            `}

            <div class="field">
                <label>LOW STOCK ALERT LEVEL</label>
                <input id="bcStockMin" type="number" min="0" step="1"
                    value="${old?.min_stock ?? 5}">
            </div>

            <div class="field full">
    <label>PRODUCT IMAGE</label>

    <input
        type="hidden"
        id="bcStockImageCurrent"
        value="${esc(old?.image_url || '')}"
    >

    <div
        id="bcStockImageDrop"
        onclick="uploadBCStockImageOnClick(event)"
        ondragover="event.preventDefault(); this.classList.add('drag-over')"
        ondragleave="this.classList.remove('drag-over')"
        ondrop="dropBCStockImage(event)"
        style="
            border:2px dashed var(--border, #888);
            border-radius:14px;
            padding:22px;
            text-align:center;
            cursor:pointer;
            min-height:150px;
        "
    >
        <div id="bcStockImagePlaceholder">
            <div style="font-size:32px">📸</div>
            <b>Drag & Drop Image Here</b>
            <p class="muted">or click to browse</p>
            <small>JPG, PNG, WebP · Maximum 1 MB</small>
        </div>

        <img
            id="bcStockImagePreview"
            src="${esc(old?.image_url || '')}"
            style="
                display:${old?.image_url ? 'block' : 'none'};
                max-width:100%;
                max-height:180px;
                margin:auto;
                object-fit:contain;
                border-radius:10px;
            "
        >
    </div>

    <input
        type="file"
        id="bcStockImageInput"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onchange="previewBCStockImage(this.files[0])"
    >

    <small class="muted">
        ${old?.image_url ? 'Choose another image to replace the current one.' : 'No image selected yet.'}
    </small>
</div>

            <div class="field full">
                <label>DESCRIPTION</label>
                <textarea id="bcStockDesc">${esc(old?.description || '')}</textarea>
            </div>
        </div>

        <div class="modal-actions">
            <button class="btn btn-light" onclick="closeModal()">Cancel</button>
            <button class="btn btn-primary" onclick="saveBCStockItem()">
                ${old ? 'Update item' : 'Save item'}
            </button>
        </div>
    `;

    $('#modalBackdrop').classList.add('open');
}

async function saveBCStockItem() {
    try {
        const name = $('#bcStockName').value.trim();
        const cost = Number($('#bcStockCost').value);
        const selling = Number($('#bcStockSelling').value);
        const min = Number($('#bcStockMin').value);

        if (!name) throw new Error('Product name is required.');

        if ([cost, selling, min].some(n => !Number.isFinite(n) || n < 0)) {
            throw new Error('Invalid price or stock alert level.');
        }

        if (!Number.isInteger(min)) {
            throw new Error('Low stock level must be a whole number.');
        }

        const currentImage =
    document.getElementById('bcStockImageCurrent')?.value || null;

const imageUrl = await uploadBCStockImage(currentImage);

        const payload = {
            name,
            sku: $('#bcStockSku').value.trim() || null,
            category: $('#bcStockCategory').value.trim() || null,
            cost_price: cost,
            selling_price: selling,
            min_stock: min,
            image_url: imageUrl,
            description: $('#bcStockDesc').value.trim() || null
        };

        if (stockEditId) {
            const { error } = await central
                .from('bc_stock_items')
                .update(payload)
                .eq('id', stockEditId);

            if (error) throw error;

        } else {
            const qty = Number($('#bcStockQty').value);

            if (!Number.isInteger(qty) || qty < 0) {
                throw new Error('Invalid opening quantity.');
            }

            const { data: item, error } = await central
                .from('bc_stock_items')
                .insert({ ...payload, quantity: qty })
                .select()
                .single();

            if (error) throw error;

            if (qty > 0) {
                const { error: movementError } = await central
                    .from('bc_stock_movements')
                    .insert({
                        item_id: item.id,
                        movement_type: 'opening',
                        quantity_change: qty,
                        quantity_before: 0,
                        quantity_after: qty,
                        unit_cost: cost,
                        note: 'Opening stock',
                        created_by: user.id
                    });

                if (movementError) {
                    await central.from('bc_stock_items')
                        .delete().eq('id', item.id);
                    throw movementError;
                }
                if (cost > 0) {
                    const expense = await central.from('mimo_expenses').insert({expense_date:today,category:'Stock Purchase',description:`Opening stock · ${item.name} × ${qty}`,amount:Number((cost*qty).toFixed(2)),website_code:'BC',actor:user.id});
                    if (expense.error) throw expense.error;
                }
            }
        }

        bcStockImageFile = null;
        if (bcStockImagePreviewUrl) {
            URL.revokeObjectURL(bcStockImagePreviewUrl);
            bcStockImagePreviewUrl = null;
        }

        closeModal();
        await refreshStock();

        toast('Books Corner stock saved.');

    } catch (e) {
        toast('Save failed: ' + e.message);
    }
}

async function changeBCStock(itemId, quantity, type, note, unitCostOverride = null) {
    const item = bcStockItems.find(
        p => String(p.id) === String(itemId)
    );

    if (!item) throw new Error('Stock item not found.');

    const before = Number(item.quantity);
    const after = Number(quantity);
    const diff = after - before;

    if (!Number.isInteger(after) || after < 0) {
        throw new Error('Invalid stock quantity.');
    }

    if (!diff) return;

    const { error: updateError } = await central
        .from('bc_stock_items')
        .update({ quantity: after, ...(unitCostOverride === null ? {} : { cost_price: unitCostOverride }) })
        .eq('id', item.id);

    if (updateError) throw updateError;

    const { error: movementError } = await central
        .from('bc_stock_movements')
        .insert({
            item_id: item.id,
            movement_type: type,
            quantity_change: diff,
            quantity_before: before,
            quantity_after: after,
            unit_cost: Number(unitCostOverride === null ? item.cost_price || 0 : unitCostOverride),
            note,
            created_by: user.id
        });

    if (movementError) {
        const rollback = await central
            .from('bc_stock_items')
            .update({ quantity: before })
            .eq('id', item.id);

        if (rollback.error) {
            throw new Error(
                'Movement failed and rollback failed: ' +
                movementError.message + ' / ' + rollback.error.message
            );
        }

        throw movementError;
    }
}

async function restockBCItem(id) {
    const item=bcStockItems.find(p=>String(p.id)===String(id));if(!item)return toast('Item not found.');
    const qtyText=prompt(`Restock ${item.name}. Enter quantity:`,'10');if(qtyText===null)return;
    const qty=Number(qtyText);if(!Number.isInteger(qty)||qty<=0)return toast('Enter a whole quantity greater than zero.');
    const costText=prompt('Enter unit purchase cost (LKR):',String(item.cost_price||0));if(costText===null)return;
    const unitCost=Number(costText);if(!Number.isFinite(unitCost)||unitCost<0)return toast('Enter a valid unit cost.');
    const supplier=prompt('Supplier / invoice note:','')||'';
    try{await changeBCStock(id,Number(item.quantity)+qty,'restock','Stock purchase · '+supplier,unitCost);
      const {error}=await central.from('mimo_expenses').insert({expense_date:today,category:'Stock Purchase',description:`${item.name} × ${qty}${supplier?' · '+supplier:''}`,amount:Number((qty*unitCost).toFixed(2)),website_code:'BC',actor:user.id});if(error)throw error;
      await refreshStock();await refreshAll();toast('Stock restocked and purchase expense recorded.');
    }catch(e){toast('Restock failed: '+e.message);}
}

async function outOfStockBCItem(id) {
    const item = bcStockItems.find(p => String(p.id) === String(id));
    if (!item) return toast('Item not found.');

    if (Number(item.quantity) === 0) {
        return toast('Already out of stock.');
    }

    if (!confirm(`Set ${item.name} quantity to zero?`)) return;

    try {
        await changeBCStock(
            id,
            0,
            'out_of_stock',
            'Manually marked out of stock'
        );

        await refreshStock();
        toast('Marked out of stock.');

    } catch (e) {
        toast('Update failed: ' + e.message);
    }
}

async function refreshTecwiseStock() {
    try {
        await loadSource('tw');
        render();
    } catch (e) {
        toast('Tecwise refresh failed: ' + e.message);
    }
}
async function deleteBCStockItem(id) {
    const item = bcStockItems.find(p => String(p.id) === String(id));
    if (!item) return toast('Item not found.');

    if (!confirm(`Remove ${item.name} from active stock?`)) return;

    try {
        const { error } = await central
            .from('bc_stock_items')
            .update({ is_active: false })
            .eq('id', id);

        if (error) throw error;

        await refreshStock();
        toast('Item removed. History is preserved.');

    } catch (e) {
        toast('Delete failed: ' + e.message);
    }
}

function stockTableName(id) {
    return id === 'bc' ? 'bc_stock_items' : 'tw_stock_items';
}

function movementTableName(id) {
    return id === 'bc'
        ? 'bc_stock_movements'
        : 'tw_stock_movements';
}

function openStockItemForm(id, itemId = null) {
    stockEditId = itemId;

    const old = itemId
        ? inventoryItems[id].find(p => String(p.id) === String(itemId))
        : null;

    if (itemId && !old) return toast('Stock item not found.');

    $('#modalEyebrow').textContent =
        id === 'bc' ? 'BOOKS CORNER STOCK' : 'TECWISE STOCK';

    $('#modalTitle').textContent =
        old ? 'Edit stock item' : 'Add stock item';

    $('#modalBody').innerHTML = `
        <div class="form-grid">

            <div class="field full">
                <label>PRODUCT NAME</label>
                <input id="stockName"
                    value="${esc(old?.name || '')}"
                    required>
            </div>

            <div class="field">
                <label>SKU</label>
                <input id="stockSku"
                    value="${esc(old?.sku || '')}">
            </div>

            <div class="field">
                <label>CATEGORY</label>
                <input id="stockCategory"
                    value="${esc(old?.category || '')}">
            </div>

            <div class="field">
                <label>COST PRICE</label>
                <input id="stockCost"
                    type="number" min="0" step="0.01"
                    value="${old?.cost_price ?? 0}">
            </div>

            <div class="field">
                <label>SELLING PRICE</label>
                <input id="stockSelling"
                    type="number" min="0" step="0.01"
                    value="${old?.selling_price ?? 0}">
            </div>

            ${old ? '' : `
                <div class="field">
                    <label>OPENING QUANTITY</label>
                    <input id="stockQuantity"
                        type="number" min="0" step="1" value="0">
                </div>
            `}

            <div class="field">
                <label>LOW STOCK ALERT LEVEL</label>
                <input id="stockMin"
                    type="number" min="0" step="1"
                    value="${old?.min_stock ?? 5}">
            </div>

            <div class="field full">
                <label>IMAGE URL</label>
                <input id="stockImage"
                    type="url"
                    value="${esc(old?.image_url || '')}"
                    placeholder="https://example.com/image.jpg">
            </div>

            <div class="field full">
                <label>DESCRIPTION</label>
                <textarea id="stockDescription"
                    rows="3">${esc(old?.description || '')}</textarea>
            </div>
        </div>

        <div class="modal-actions">
            <button class="btn btn-light" onclick="closeModal()">
                Cancel
            </button>

            <button class="btn btn-primary"
                onclick="saveStockItem('${id}')">
                ${old ? 'Update item' : 'Save item'}
            </button>
        </div>
    `;

    $('#modalBackdrop').classList.add('open');
}

async function saveStockItem(id) {
    try {
        const name = $('#stockName').value.trim();
        const sku = $('#stockSku').value.trim() || null;
        const cost = Number($('#stockCost').value);
        const selling = Number($('#stockSelling').value);
        const min = Number($('#stockMin').value);

        if (!name) throw new Error('Product name is required.');

        if ([cost, selling, min].some(n => !Number.isFinite(n) || n < 0)) {
            throw new Error('Enter valid prices and stock alert level.');
        }

        if (!Number.isInteger(min)) {
            throw new Error('Stock alert level must be a whole number.');
        }

        const payload = {
            name,
            sku,
            category: $('#stockCategory').value.trim() || null,
            cost_price: cost,
            selling_price: selling,
            min_stock: min,
            image_url: $('#stockImage').value.trim() || null,
            description: $('#stockDescription').value.trim() || null
        };

        const tableName = stockTableName(id);

        if (stockEditId) {
            const { error } = await central
                .from(tableName)
                .update(payload)
                .eq('id', stockEditId);

            if (error) throw error;

        } else {
            const quantity = Number($('#stockQuantity').value);

            if (!Number.isInteger(quantity) || quantity < 0) {
                throw new Error('Enter a valid opening quantity.');
            }

            const { data: inserted, error } = await central
                .from(tableName)
                .insert({ ...payload, quantity })
                .select()
                .single();

            if (error) throw error;

            if (quantity > 0) {
                const { error: movementError } = await central
                    .from(movementTableName(id))
                    .insert({
                        item_id: inserted.id,
                        movement_type: 'opening',
                        quantity_change: quantity,
                        quantity_before: 0,
                        quantity_after: quantity,
                        unit_cost: cost,
                        note: 'Opening stock',
                        created_by: user.id
                    });

                if (movementError) {
                    await central.from(tableName)
                        .delete().eq('id', inserted.id);
                    throw movementError;
                }
            }
        }

        closeModal();
        await refreshStock();

        toast(stockEditId ? 'Stock item updated.' : 'Stock item added.');

    } catch (e) {
        toast('Save failed: ' + e.message);
    }
}

async function changeStockQuantity(id, itemId, newQuantity, type, note = '') {
    const item = inventoryItems[id].find(
        p => String(p.id) === String(itemId)
    );

    if (!item) throw new Error('Stock item not found.');

    const before = Number(item.quantity);
    const after = Number(newQuantity);
    const difference = after - before;

    if (!Number.isInteger(after) || after < 0) {
        throw new Error('Invalid stock quantity.');
    }

    if (difference === 0) return;

    const { error: updateError } = await central
        .from(stockTableName(id))
        .update({ quantity: after })
        .eq('id', item.id);

    if (updateError) throw updateError;

    const { error: movementError } = await central
        .from(movementTableName(id))
        .insert({
            item_id: item.id,
            movement_type: type,
            quantity_change: difference,
            quantity_before: before,
            quantity_after: after,
            unit_cost: Number(item.cost_price || 0),
            note,
            created_by: user.id
        });

    if (movementError) {
        // Best-effort rollback if the history entry fails.
        const rollback = await central
            .from(stockTableName(id))
            .update({ quantity: before })
            .eq('id', item.id);

        if (rollback.error) {
            throw new Error(
                'History save failed and quantity rollback also failed. ' +
                movementError.message + ' / ' + rollback.error.message
            );
        }

        throw movementError;
    }
}

async function restockStockItem(id, itemId) {
    const item = inventoryItems[id].find(
        p => String(p.id) === String(itemId)
    );

    if (!item) return toast('Item not found.');

    const value = prompt(
        `Restock quantity for ${item.name}:`,
        '10'
    );

    if (value === null) return;

    const qty = Number(value);

    if (!Number.isInteger(qty) || qty <= 0) {
        return toast('Enter a whole quantity greater than zero.');
    }

    try {
        await changeStockQuantity(
            id,
            itemId,
            Number(item.quantity) + qty,
            'restock',
            'Manual restock'
        );

        await refreshStock();
        toast(`${qty} units added to ${item.name}.`);

    } catch (e) {
        toast('Restock failed: ' + e.message);
    }
}

async function setStockOut(id, itemId) {
    const item = inventoryItems[id].find(
        p => String(p.id) === String(itemId)
    );

    if (!item) return toast('Item not found.');

    if (Number(item.quantity) === 0) {
        return toast('This item is already out of stock.');
    }

    if (!confirm(`Set ${item.name} quantity to zero?`)) return;

    try {
        await changeStockQuantity(
            id,
            itemId,
            0,
            'out_of_stock',
            'Manually marked out of stock'
        );

        await refreshStock();
        toast('Item marked out of stock.');

    } catch (e) {
        toast('Update failed: ' + e.message);
    }
}

async function deleteStockItem(id, itemId) {
    const item = inventoryItems[id].find(
        p => String(p.id) === String(itemId)
    );

    if (!item) return toast('Item not found.');

    if (!confirm(
        `Hide "${item.name}" from the active stock list? ` +
        `Its stock history will be preserved.`
    )) return;

    try {
        const { error } = await central
            .from(stockTableName(id))
            .update({ is_active: false })
            .eq('id', item.id);

        if (error) throw error;

        await refreshStock();
        toast('Stock item removed from active list.');

    } catch (e) {
        toast('Delete failed: ' + e.message);
    }
}

async function refreshStock() {
    try {
        await loadBooksCornerStock();
        await loadMicomateStock();
        render();
    } catch (e) {
        toast('Stock loading failed: ' + e.message);
    }
}

function openQuickRestock(id, productId = '') {
    if (id !== 'tw' || !tw || !externalSessions.tw) {
        return toast('Connect to Tecwise first.');
    }

    const products = data.sourceProducts.tw || [];

    $('#modalEyebrow').textContent = 'TECWISE INVENTORY';
    $('#modalTitle').textContent = 'Quick Restock';

    $('#modalBody').innerHTML = `
        <div class="form-grid">
            <div class="field full">
                <label>SEARCH PRODUCT</label>
                <input id="restockSearch"
                    type="search"
                    placeholder="Type product name..."
                    oninput="filterRestockProducts(this.value)">
            </div>

            <div class="field full">
                <label>SELECT PRODUCT</label>
                <select id="restockProduct">
                    <option value="">Choose product</option>
                    ${products.map(p => `
                        <option value="${esc(String(p.id))}"
                            ${String(p.id) === String(productId) ? 'selected' : ''}>
                            ${esc(p.name)} — Current stock: ${Number(p.stock || 0)}
                        </option>
                    `).join('')}
                </select>
            </div>

            <div class="field">
                <label>QUANTITY TO ADD</label>
                <input id="restockQty" type="number" min="1" placeholder="e.g. 20">
            </div>

            <div class="field">
                <label>UNIT COST (LKR)</label>
                <input id="restockCost" type="number" min="0" step="0.01"
                    placeholder="Optional">
            </div>

            <div class="field full">
                <label>NOTE / SUPPLIER</label>
                <input id="restockNote" placeholder="Supplier or invoice number">
            </div>
        </div>

        <div class="modal-actions">
            <button class="btn btn-light" onclick="closeModal()">Cancel</button>
            <button class="btn btn-primary" id="restockSaveBtn"
                onclick="saveQuickRestock()">
                Add to stock
            </button>
        </div>
    `;

    $('#modalBackdrop').classList.add('open');
}

function filterRestockProducts(query) {
    const select = $('#restockProduct');
    const previous = select.value;
    const q = String(query || '').trim().toLowerCase();

    const matches = (data.sourceProducts.tw || []).filter(p =>
        [p.name, p.category, p.id]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(q)
    );

    select.innerHTML = `
        <option value="">Choose product</option>
        ${matches.map(p => `
            <option value="${esc(String(p.id))}">
                ${esc(p.name)} — Current stock: ${Number(p.stock || 0)}
            </option>
        `).join('')}
    `;

    if (matches.some(p => String(p.id) === previous)) {
        select.value = previous;
    }
}

async function saveQuickRestock() {
    const button = $('#restockSaveBtn');

    try {
        const id = $('#restockProduct').value;
        const qty = Number($('#restockQty').value);
        const product = (data.sourceProducts.tw || []).find(
            p => String(p.id) === String(id)
        );

        if (!product) throw new Error('Select a product.');
        if (!Number.isInteger(qty) || qty <= 0) {
            throw new Error('Enter a valid quantity.');
        }

        button.disabled = true;
        button.textContent = 'Updating...';

        const oldStock = Number(product.stock || 0);
        const newStock = oldStock + qty;

        const { error } = await tw
            .from('products')
            .update({ stock: newStock })
            .eq('id', product.id);

        if (error) throw error;

        closeModal();
        await loadSource('tw');
        render();

        toast(`${product.name}: ${qty} units added. New stock: ${newStock}`);

    } catch (e) {
        toast('Restock failed: ' + e.message);
        if (button) {
            button.disabled = false;
            button.textContent = 'Add to stock';
        }
    }
}

async function removeFromStock(id, productId) {
    if (id !== 'tw' || !tw || !externalSessions.tw) {
        return toast('Connect to Tecwise first.');
    }

    const product = (data.sourceProducts.tw || []).find(
        p => String(p.id) === String(productId)
    );

    if (!product) return toast('Product not found.');

    if (!confirm(
        `Remove all ${Number(product.stock || 0)} units of ${product.name} from stock?`
    )) return;

    try {
        const { error } = await tw
            .from('products')
            .update({ stock: 0 })
            .eq('id', product.id);

        if (error) throw error;

        await loadSource('tw');
        render();

        toast('Stock quantity set to zero.');

    } catch (e) {
        toast('Remove failed: ' + e.message);
    }
}
    function updateBCImportCount() {
    const el = document.getElementById('bcImportCount');

    if (el) {
        el.textContent = bcSelectedProductIds.size;
    }
}

function toggleBCProduct(check) {
    const id = String(check.value);

    if (check.checked) {
        bcSelectedProductIds.add(id);
    } else {
        bcSelectedProductIds.delete(id);
    }

    updateBCImportCount();
}

function selectAllBCProducts() {
    document.querySelectorAll('.bc-import-check').forEach(check => {
        check.checked = true;
        bcSelectedProductIds.add(String(check.value));
    });

    updateBCImportCount();
}

function clearBCProductSelection() {
    bcSelectedProductIds.clear();

    document.querySelectorAll('.bc-import-check').forEach(check => {
        check.checked = false;
    });

    updateBCImportCount();
}

async function importSelectedBCProducts() {
    try {
        if (!bc || !externalSessions.bc) {
            throw new Error('Connect to Books Corner first.');
        }

        const selectedIds = [...bcSelectedProductIds];

        if (!selectedIds.length) {
            throw new Error('Select at least one product.');
        }

        const selected = (data.sourceProducts.bc || []).filter(p =>
            selectedIds.includes(String(p.id))
        );

        if (!selected.length) {
            throw new Error('Selected products were not found.');
        }

        const existingSKUs = new Set(
            data.products.map(p => String(p.sku || '').toLowerCase())
        );

        const newProducts = selected
            .filter(p => !existingSKUs.has(
                ('BC-' + p.id).toLowerCase()
            ))
            .map(p => ({
                name: p.name || p.name_en || p.name_si || 'Imported item',
                sku: 'BC-' + p.id,
                category: p.category || null,
                stock: 0,
                reorder_level: 5,
                unit_cost: 0,
                image_url: p.image || p.image_url || null
            }));

        const skipped = selected.length - newProducts.length;

        if (!newProducts.length) {
            throw new Error('All selected products are already imported.');
        }

        if (!confirm(
            `${newProducts.length} products will be copied to Central Inventory.\n\n` +
            `Duplicates skipped: ${skipped}\n\n` +
            `Initial stock will be 0. Continue?`
        )) {
            return;
        }

        const { data: inserted, error } = await central
            .from('mimo_products')
            .insert(newProducts)
            .select();

        if (error) throw error;

        await audit(
            'IMPORT_BC_PRODUCTS',
            'products',
            'books-corner',
            {
                imported: inserted?.length || 0,
                skipped,
                source_ids: selected.map(p => String(p.id))
            }
        );

        bcSelectedProductIds.clear();

        await refreshAll();

        inventoryBusiness = 'central';
        inventorySearch = '';

        nav('inventory');

        toast(
            `${inserted?.length || 0} products imported. ` +
            `${skipped} duplicates skipped.`
        );

    } catch (e) {
        toast('Import failed: ' + e.message);
    }
}
    function selectInventoryBusiness(id) {
        inventoryBusiness = id;
        inventorySearch = '';
        render();
    }

    function searchInventory(value) {
        inventorySearch = value;
        const input = document.activeElement;
        const position = input?.selectionStart;

        render();

        const newInput = document.querySelector(
            '#pageContent input[type="search"]'
        );

        if (newInput) {
            newInput.focus();
            newInput.setSelectionRange(position, position);
        }
    }

    function selectInventoryView(view) {
    inventoryView = view;
    inventorySearch = '';
    render();
}

async function updateWebsiteStock(id, productId) {
    if (id !== 'tw') {
        return toast('Books Corner stock is not configured yet.');
    }

    if (!tw || !externalSessions.tw) {
        return toast('Please sign in to Tecwise first.');
    }

    const product = (data.sourceProducts.tw || []).find(
        p => String(p.id) === String(productId)
    );

    if (!product) return toast('Product not found.');

    const value = prompt(
        'Enter new stock quantity:',
        product.stock ?? 0
    );

    if (value === null) return;

    const quantity = Number(value);

    if (!Number.isInteger(quantity) || quantity < 0) {
        return toast('Invalid stock quantity.');
    }

    try {
        const { error } = await tw
            .from('products')
            .update({ stock: quantity })
            .eq('id', productId);

        if (error) throw error;

        await loadSource('tw');
        render();
        toast('Stock updated successfully.');

    } catch (error) {
        toast('Stock update failed: ' + error.message);
    }
}

    function websites() {
        const card = (id, title, domain, client, items) => {
            const connected = !!client?.auth?.getSession;

            return `
                <div class="panel">
                    <div class="panel-head">
                        <div>
                            <h3>${title}</h3>
                            <p>${domain}</p>
                        </div>
                        ${pill(connected ? 'Connector ready' : 'Not configured')}
                    </div>

                    <div class="stat-value">${items.length}</div>

                    <div class="stat-foot">
                        ${externalSessions[id]
                    ? 'Authenticated admin session'
                    : client?.auth
                        ? 'Separate admin login required'
                        : 'Waiting for configuration'}
                    </div>

                    <div class="toolbar" style="margin-top:14px">
                        ${client
                    ? `
                                <button class="btn btn-primary" onclick="externalLogin('${id}')">
                                    ${externalSessions[id] ? 'Switch / sign in' : 'Sign in to ' + title}
                                </button>

                                ${externalSessions[id]
                        ? `<button class="btn btn-light" onclick="externalLogout('${id}')">Sign out</button>`
                        : ''}
                            `
                    : 'Connector unavailable'}
                    </div>

                    ${!externalSessions[id]
                    ? `
                            <div class="notice">
                                Sign in using this website’s existing admin account.
                                MICOMATE does not share or store its password.
                            </div>
                        `
                    : `
                            <div class="toolbar">
                                <button class="btn btn-primary" onclick="externalAdd('${id}')">＋ Add product</button>
                                <button class="btn btn-light" onclick="loadExternal('${id}')">Refresh</button>
                            </div>

                            ${table(
                        ['PRODUCT', 'CATEGORY', 'PRICE', 'STOCK', 'STATUS', 'ACTIONS'],
                        items.map(p => `
                                    <tr>
                                        <td class="strong">
                                            ${esc(p.name)}
                                            ${p.nameSi ? `<small>${esc(p.nameSi)}</small>` : ''}
                                        </td>
                                        <td>${esc(p.category)}</td>
                                        <td>${money(p.price)}</td>
                                        <td>${p.stock === null ? '—' : p.stock}</td>
                                        <td>${pill(p.active ? 'Active' : 'Hidden')}</td>
                                        <td>
                                            <button class="btn btn-light" onclick="externalEdit('${id}','${String(p.id)}')">Edit</button>
                                            <button class="btn btn-light" onclick="externalDelete('${id}','${String(p.id)}')">Delete</button>
                                        </td>
                                    </tr>
                                `).join('')
                    )}
                        `
                }
                </div>
            `;
        };

        return `
            <div class="grid cards-3">
                ${card('bc', 'Books Corner', 'bookscorner.lk', bc, data.sourceProducts.bc)}
                ${card('tw', 'Tecwise', 'tecwise.lk', tw, data.sourceProducts.tw)}

                <div class="panel">
                    <div class="panel-head">
                        <div>
                            <h3>MICOMATE</h3>
                            <p>Central workspace</p>
                        </div>
                        ${pill('Connected')}
                    </div>
                    <div class="stat-value">${data.products.length}</div>
                    <div class="stat-foot">Central inventory records</div>
                </div>
            </div>

            <div class="notice">
                Each website retains its own Supabase project, Auth users, tables and stock.
                Product changes are sent directly to that website’s database and remain subject to its existing Row Level Security policies.
            </div>
        `;
    }

    function employees() {
        const active=data.employees.filter(e=>e.active).length;
        const withLogin=data.employees.filter(e=>e.auth_user_id).length;
        return `<div class="grid stats">${stat('Employees',data.employees.length,'All registered staff')}${stat('Active',active,'Currently active')}${stat('Worker logins',withLogin,'Accounts linked')}</div>
            <div class="toolbar"><button class="btn btn-primary" onclick="openForm('employee')">＋ Add employee</button></div>
            ${table(['EMPLOYEE','WORKER CODE','PHONE','LOGIN EMAIL','BUSINESS','MONTHLY BASE','PROFIT COMMISSION','TARGET / MONTH','STATUS','ACCOUNT'],data.employees.map(e=>`<tr>
                <td class="strong">${esc(e.full_name)}<small class="muted">${esc(e.role||'Worker')}</small></td><td>${esc(e.worker_code||'—')}</td><td>${esc(e.phone||'—')}</td><td>${esc(e.email||'—')}</td><td>${esc((e.business_code||'Both').toUpperCase())}</td><td>${money(e.monthly_salary)}</td><td>${Number(e.commission_rate||0)}%</td><td>${Number(e.monthly_order_target||0)}</td><td>${pill(e.active?'Active':'Inactive')}</td><td><button class="btn btn-light btn-sm" onclick="editWorkerRates('${e.id}')">Profile / Rates</button> <button class="btn btn-light btn-sm" onclick="createWorkerAccount('${e.id}')">${e.auth_user_id?'Manage login':'Create login'}</button></td></tr>`).join(''))}`;
    }

    function attendance() {
        return `
            <div class="toolbar">
                <button class="btn btn-primary" onclick="openForm('attendance')">＋ Record attendance</button>
            </div>

            ${table(
            ['DATE', 'EMPLOYEE', 'CHECK IN', 'CHECK OUT', 'STATUS', 'NOTES'],
            data.attendance.map(a => `
                    <tr>
                        <td>${a.work_date}</td>
                        <td>${esc(data.employees.find(e => e.id === a.employee_id)?.full_name || '—')}</td>
                        <td>${a.check_in ? new Date(a.check_in).toLocaleTimeString() : '—'}</td>
                        <td>${a.check_out ? new Date(a.check_out).toLocaleTimeString() : '—'}</td>
                        <td>${pill(a.status)}</td>
                        <td>${esc(a.notes || '')}</td>
                    </tr>
                `).join('')
        )}
        `;
    }

    let payrollMonth = new Date().toISOString().slice(0,7);
    const payrollMoney = n => Number(n || 0).toLocaleString('en-LK',{minimumFractionDigits:2,maximumFractionDigits:2});
    function monthBounds(key){const [y,m]=key.split('-').map(Number);return {start:`${key}-01`,end:new Date(y,m,0).toISOString().slice(0,10)};}
    function workerOrders(employee,key){const {start,end}=monthBounds(key),code=String(employee.worker_code||'').trim().toUpperCase();const found=new Map();data.orders.forEach(o=>{const day=String(o.created_at||'').slice(0,10);if(day<start||day>end)return;if(employee.business_code==='BC'&&o.source==='Tecwise')return;if(employee.business_code==='TW'&&o.source==='Books Corner')return;if(o.assigned_employee===employee.id||(code&&String(o.worker_code||'').trim().toUpperCase()===code))found.set(o.id,o);});return [...found.values()];}
    function orderCostAndProfit(o){
        const recipe=data.recipes.find(r=>r.id===o.recipe_id);if(!recipe||!recipe.items?.length)return {known:false,profit:0,cost:0,reason:'Recipe cost not configured'};
        let productCost=0,known=true;
        for(const item of recipe.items){let unit=0;if(item.stock_item_id){const st=item.stock_item||bcStockItems.find(x=>x.id===item.stock_item_id);if(!st||st.cost_price==null){known=false;break;}unit=Number(st.cost_price||0);}else if(item.product_id){const p=data.products.find(x=>x.id===item.product_id);if(!p||p.unit_cost==null){known=false;break;}unit=Number(p.unit_cost||0);}else{known=false;break;}productCost+=unit*Number(item.quantity||0);}
        if(!known)return {known:false,profit:0,cost:productCost,reason:'One or more component costs are missing'};
        const code=o.source==='Books Corner'?'BC':o.source==='Tecwise'?'TW':null;const setting=data.businessSettings.find(x=>x.business_code===code);const delivery=Number(o.delivery_cost??setting?.delivery_charge??0);const other=Number(o.other_direct_costs||0);const profit=Number(o.cod||0)-productCost-delivery-other;
        return {known:true,profit,cost:productCost+delivery+other,productCost,delivery,other};
    }
    function payrollMetrics(employee,key){
        const {start,end}=monthBounds(key);const workedDays=new Set(data.attendance.filter(a=>a.employee_id===employee.id&&a.work_date>=start&&a.work_date<=end&&['present','worked','late','half day'].includes(String(a.status||'').toLowerCase())).map(a=>a.work_date)).size;
        const orders=workerOrders(employee,key);let actualProfit=0,commission=0,pending=0;orders.forEach(o=>{const p=orderCostAndProfit(o);if(!p.known){pending++;return;}actualProfit+=p.profit;commission+=Math.max(0,p.profit)*Number(employee.commission_rate||0)/100;});
        const overtime=data.overtime.filter(x=>x.employee_id===employee.id&&x.overtime_date>=start&&x.overtime_date<=end&&x.status==='Approved');const overtimePay=overtime.reduce((sum,x)=>sum+Number(x.amount||0),0);
        const monthly=Number(employee.monthly_salary||0),daily=Number(employee.daily_rate||0),base=monthly+workedDays*daily;
        return {workedDays,orderCount:orders.length,orders,monthly,daily,base,actualProfit,commission,profitPending:pending,overtimePay,overtimeHours:overtime.reduce((a,x)=>a+Number(x.hours||0),0),overtimeCount:overtime.length,target:Number(employee.monthly_order_target||0),bonus:0,deductions:0};
    }
    function payroll(){
        const key=payrollMonth,metrics=data.employees.filter(e=>e.active).map(e=>({e,...payrollMetrics(e,key)}));const saved=new Map(data.payrollItems.filter(x=>x.month_key===key).map(x=>[x.employee_id,x]));
        const expected=metrics.reduce((a,x)=>a+(saved.get(x.e.id)?.status==='Paid'?0:(x.base+x.commission+x.overtimePay+Number(saved.get(x.e.id)?.bonus||0)-Number(saved.get(x.e.id)?.deductions||0))),0);const paid=data.payrollItems.filter(x=>x.month_key===key&&x.status==='Paid').reduce((a,x)=>a+Number(x.net_pay||0),0);
        return `<div class="toolbar payroll-toolbar"><div class="field"><label>PAYROLL MONTH</label><input type="month" value="${key}" onchange="setPayrollMonth(this.value)"></div><button class="btn btn-light" onclick="openOvertimeForm()">＋ Add overtime</button><button class="btn btn-light" onclick="refreshPayroll()">↻ Refresh</button><button class="btn btn-primary" onclick="generatePayroll()">Generate / Update Payroll</button></div>
        <div class="grid stats">${stat('Active workers',metrics.length,'Employees')}${stat('Expected unpaid',money(expected),'Selected month')}${stat('Already paid',money(paid),'Payment records')}${stat('Profit pending',metrics.reduce((a,x)=>a+x.profitPending,0),'Orders missing cost data')}</div>
        <div class="notice">Order commission = assigned order COD − recipe component cost − configured delivery charge − other direct costs, multiplied by each worker’s commission %. Assignment is counted without waiting for Delivered. If cost data is missing, that order is marked Profit Pending and no estimated commission is added.</div>
        <div class="panel"><div class="panel-head"><div><h3>Employee payroll breakdown</h3><p>${key} · individual salary rules</p></div></div><div class="table-wrap"><table><thead><tr><th>EMPLOYEE</th><th>WORK DAYS</th><th>ASSIGNED ORDERS</th><th>ACTUAL PROFIT</th><th>COMMISSION</th><th>OVERTIME</th><th>EXPECTED PAY</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>${metrics.map(x=>{const item=saved.get(x.e.id),net=item?Number(item.net_pay||0):x.base+x.commission+x.overtimePay;return `<tr><td><b>${esc(x.e.full_name)}</b><small class="muted">${esc(x.e.worker_code||'')}</small></td><td>${x.workedDays}</td><td>${x.orderCount}${x.target?`<small class="muted">${Math.round(x.orderCount/x.target*100)}% of ${x.target}</small>`:''}</td><td>${money(x.actualProfit)}${x.profitPending?`<small class="muted">${x.profitPending} pending</small>`:''}</td><td>${money(x.commission)}</td><td>${money(x.overtimePay)}</td><td><b>${money(net)}</b></td><td>${pill(item?.status||'Not generated')}</td><td><button class="btn btn-light btn-sm" onclick="editWorkerRates('${x.e.id}')">Rates</button> <button class="btn btn-light btn-sm" onclick="printPaysheet('${item?.id||''}','${x.e.id}')">Paysheet</button> ${item?.status==='Paid'?'Paid':item?`<button class="btn btn-light btn-sm" onclick="adjustPayroll('${item.id}')">Adjust</button> <button class="btn btn-primary btn-sm" onclick="payWorker('${item.id}')">Record payment</button>`:'—'}</td></tr>`}).join('')||'<tr><td colspan="9">No active employees.</td></tr>'}</tbody></table></div></div>
        <div class="panel"><div class="panel-head"><div><h3>Overtime records</h3><p>Hourly or fixed session payments · approval required</p></div></div>${table(['DATE','EMPLOYEE','TIME','HOURS','METHOD','AMOUNT','STATUS'],data.overtime.filter(x=>x.overtime_date?.startsWith(key)).map(x=>`<tr><td>${esc(x.overtime_date)}</td><td>${esc(data.employees.find(e=>e.id===x.employee_id)?.full_name||'—')}</td><td>${esc(x.start_time||'—')} – ${esc(x.end_time||'—')}</td><td>${Number(x.hours||0).toFixed(2)}</td><td>${esc(x.pay_method)}</td><td>${money(x.amount)}</td><td>${x.status==='Pending'?`<button class="btn btn-primary btn-sm" onclick="approveOvertime('${x.id}')">Approve</button>`:pill(x.status)}</td></tr>`).join(''))}</div>`;
    }
    function setPayrollMonth(v){if(/^\d{4}-\d{2}$/.test(v)){payrollMonth=v;render();}}
    async function refreshPayroll(){await refreshAll();toast('Payroll recalculated from assigned orders, attendance and approved overtime.');}
    async function editWorkerRates(id){const e=data.employees.find(x=>x.id===id);if(!e)return;$('#modalEyebrow').textContent='EMPLOYEE PROFILE & PAY RULES';$('#modalTitle').textContent=e.full_name;$('#modalBody').innerHTML=`<div class="form-grid"><div class="field"><label>MONTHLY BASE (LKR)</label><input id="prMonthly" type="number" min="0" value="${Number(e.monthly_salary||0)}"></div><div class="field"><label>PER WORKED DAY (LKR)</label><input id="prDaily" type="number" min="0" value="${Number(e.daily_rate||0)}"></div><div class="field"><label>PROFIT COMMISSION (%)</label><input id="prCommission" type="number" min="0" max="100" step="0.01" value="${Number(e.commission_rate||0)}"></div><div class="field"><label>MONTHLY ORDER TARGET</label><input id="prTarget" type="number" min="0" step="1" value="${Number(e.monthly_order_target||0)}"></div><div class="field"><label>BUSINESS</label><select id="prBusiness"><option value="Both" ${e.business_code==='Both'?'selected':''}>Both</option><option value="BC" ${e.business_code==='BC'?'selected':''}>Books Corner</option><option value="TW" ${e.business_code==='TW'?'selected':''}>Tecwise</option></select></div></div><div class="modal-actions"><button class="btn btn-light" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveWorkerRates('${id}')">Save profile</button></div>`;$('#modalBackdrop').classList.add('open');}
    async function saveWorkerRates(id){try{const payload={monthly_salary:Number($('#prMonthly').value||0),daily_rate:Number($('#prDaily').value||0),commission_rate:Number($('#prCommission').value||0),monthly_order_target:Number($('#prTarget').value||0),business_code:$('#prBusiness').value};if(Object.values(payload).some(v=>typeof v==='number'&&(!Number.isFinite(v)||v<0))||payload.commission_rate>100)throw new Error('Enter valid non-negative rates; commission must be 0–100%.');const {error}=await central.from('mimo_employees').update(payload).eq('id',id);if(error)throw error;await audit('UPDATE_EMPLOYEE_PAY_RULES','employee',id,payload);closeModal();await refreshAll();toast('Employee profile and pay rules saved.');}catch(e){toast('Could not save employee settings: '+e.message);}}
    function openOvertimeForm(){const workers=data.employees.filter(e=>e.active);$('#modalEyebrow').textContent='OVERTIME MANAGEMENT';$('#modalTitle').textContent='Add overtime session';$('#modalBody').innerHTML=`<div class="form-grid"><div class="field"><label>EMPLOYEE</label><select id="otEmployee">${workers.map(e=>`<option value="${e.id}">${esc(e.full_name)} · ${esc(e.worker_code||'')}</option>`).join('')}</select></div><div class="field"><label>DATE</label><input id="otDate" type="date" value="${today}"></div><div class="field"><label>START TIME</label><input id="otStart" type="time" value="17:00"></div><div class="field"><label>END TIME</label><input id="otEnd" type="time" value="20:00"></div><div class="field"><label>PAYMENT METHOD</label><select id="otMethod" onchange="toggleOvertimeMethod()"><option value="hourly">Hourly rate</option><option value="fixed">Fixed session amount</option></select></div><div class="field"><label>RATE / FIXED AMOUNT (LKR)</label><input id="otRate" type="number" min="0" step="0.01" value="500"></div><div class="field full"><label>DESCRIPTION</label><input id="otNote" placeholder="Optional overtime details"></div></div><div class="notice" id="otCalc">Hours and amount will be calculated on save. Approval is required before payroll.</div><div class="modal-actions"><button class="btn btn-light" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveOvertime()">Save overtime</button></div>`;$('#modalBackdrop').classList.add('open');}
    function toggleOvertimeMethod(){const method=$('#otMethod')?.value;const rate=$('#otRate');if(rate)rate.previousElementSibling.textContent=method==='hourly'?'HOURLY RATE (LKR)':'FIXED SESSION AMOUNT (LKR)';}
    async function saveOvertime(){try{const employee_id=$('#otEmployee').value,date=$('#otDate').value,start=$('#otStart').value,end=$('#otEnd').value,method=$('#otMethod').value,rate=Number($('#otRate').value||0);if(!employee_id||!date||!start||!end||rate<0)throw new Error('Complete overtime details.');const mins=(t)=>{const [h,m]=t.split(':').map(Number);return h*60+m;};const diff=mins(end)-mins(start);if(diff<=0)throw new Error('End time must be later than start time. Overnight sessions must be entered as separate supported dates.');const hours=diff/60,amount=method==='hourly'?hours*rate:rate;const {error}=await central.from('mimo_overtime').insert({employee_id,overtime_date:date,start_time:start,end_time:end,hours,pay_method:method,rate,amount,description:$('#otNote').value.trim()||null,status:'Pending',created_by:user.id});if(error)throw error;await audit('CREATE_OVERTIME','overtime',date,{employee_id,hours,amount,method});closeModal();await refreshAll();toast('Overtime saved as Pending approval.');}catch(e){toast('Overtime save failed: '+e.message);}}
    async function approveOvertime(id){try{const {error}=await central.from('mimo_overtime').update({status:'Approved',approved_by:user.id,approved_at:new Date().toISOString()}).eq('id',id).eq('status','Pending');if(error)throw error;await audit('APPROVE_OVERTIME','overtime',id);await refreshAll();toast('Overtime approved and included in expected payroll.');}catch(e){toast('Approval failed: '+e.message);}}
    async function generatePayroll(){try{const key=payrollMonth,{start}=monthBounds(key);const active=data.employees.filter(e=>e.active);if(!active.length)throw new Error('No active employees.');for(const e of active){const m=payrollMetrics(e,key),existing=data.payrollItems.find(x=>x.employee_id===e.id&&x.month_key===key);if(existing?.status==='Paid')continue;const bonus=Number(existing?.bonus||0),deductions=Number(existing?.deductions||0),gross=m.base+m.commission+m.overtimePay+bonus,net=Math.max(0,gross-deductions);const payload={employee_id:e.id,month_key:key,month_start:start,worked_days:m.workedDays,order_count:m.orderCount,monthly_base:m.monthly,daily_rate:m.daily,order_rate:0,actual_profit:m.actualProfit,commission_rate:Number(e.commission_rate||0),commission_total:m.commission,overtime_total:m.overtimePay,overtime_hours:m.overtimeHours,bonus,deductions,gross_pay:gross,net_pay:net,profit_pending_count:m.profitPending,status:'Unpaid',updated_at:new Date().toISOString()};const q=existing?central.from('mimo_payroll_items').update(payload).eq('id',existing.id):central.from('mimo_payroll_items').insert(payload);const {error}=await q;if(error)throw error;}await audit('GENERATE_PAYROLL','payroll',key,{workers:active.length});await refreshAll();toast('Payroll generated. Paid records preserved.');}catch(e){toast('Payroll generation failed: '+e.message+' — run FINAL_PAYROLL_MIGRATION.sql first.');}}
    async function adjustPayroll(id){const item=data.payrollItems.find(x=>x.id===id);if(!item||item.status==='Paid')return toast('Paid payroll is locked.');$('#modalEyebrow').textContent='PAYROLL ADJUSTMENT';$('#modalTitle').textContent=`Adjust ${item.month_key}`;$('#modalBody').innerHTML=`<div class="form-grid"><div class="field"><label>BONUS (LKR)</label><input id="payBonus" type="number" min="0" step="0.01" value="${Number(item.bonus||0)}"></div><div class="field"><label>DEDUCTIONS (LKR)</label><input id="payDeductions" type="number" min="0" step="0.01" value="${Number(item.deductions||0)}"></div></div><div class="notice">This changes only this unpaid payroll snapshot. Once paid, it is locked.</div><div class="modal-actions"><button class="btn btn-light" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="savePayrollAdjustment('${id}')">Save adjustment</button></div>`;$('#modalBackdrop').classList.add('open');}
    async function savePayrollAdjustment(id){try{const item=data.payrollItems.find(x=>x.id===id);if(!item||item.status==='Paid')throw new Error('Paid payroll is locked.');const bonus=Number($('#payBonus').value||0),deductions=Number($('#payDeductions').value||0),gross=Number(item.gross_pay||0);if(bonus<0||deductions<0||deductions>gross+bonus)throw new Error('Invalid bonus or deductions.');const newGross=gross+bonus-Number(item.bonus||0);const newNet=newGross-deductions;const {error}=await central.from('mimo_payroll_items').update({bonus,gross_pay:newGross,deductions,net_pay:newNet,updated_at:new Date().toISOString()}).eq('id',id).eq('status','Unpaid');if(error)throw error;await audit('ADJUST_PAYROLL','payroll',id,{bonus,deductions});closeModal();await refreshAll();toast('Payroll adjustment saved.');}catch(e){toast('Adjustment failed: '+e.message);}}
    function payWorker(id){const item=data.payrollItems.find(x=>x.id===id);if(!item||item.status==='Paid')return toast('This payroll is already paid or unavailable.');const emp=data.employees.find(e=>e.id===item.employee_id);$('#modalEyebrow').textContent='SALARY PAYMENT';$('#modalTitle').textContent=`Record payment · ${emp?.full_name||'Worker'}`;$('#modalBody').innerHTML=`<div class="notice">Upload the bank transfer receipt. Only after the payment is recorded will the paysheet show PAID to the worker.</div><div class="form-grid"><div class="field"><label>PAYMENT DATE</label><input id="paymentDate" type="date" value="${new Date().toISOString().slice(0,10)}"></div><div class="field"><label>BANK REFERENCE / TRANSACTION ID</label><input id="paymentRef" placeholder="Optional reference"></div><div class="field full"><label>BANK TRANSFER RECEIPT (PDF / JPG / PNG)</label><input id="paymentReceipt" type="file" accept="application/pdf,image/jpeg,image/png" required></div></div><p><b>Net salary: ${money(item.net_pay)}</b></p><div class="modal-actions"><button class="btn btn-light" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="submitPayrollPayment('${id}')">Confirm paid & upload receipt</button></div>`;$('#modalBackdrop').classList.add('open');}
    async function submitPayrollPayment(id){try{const item=data.payrollItems.find(x=>x.id===id),file=$('#paymentReceipt')?.files?.[0];if(!item||item.status==='Paid')throw new Error('Payroll is already paid or unavailable.');if(!file)throw new Error('Please attach the bank receipt.');if(file.size>8*1024*1024)throw new Error('Receipt must be 8 MB or smaller.');if(!['application/pdf','image/jpeg','image/png'].includes(file.type))throw new Error('Use PDF, JPG or PNG receipt.');const emp=data.employees.find(e=>e.id===item.employee_id);const path=`${emp.id}/${item.id}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;const up=await central.storage.from('payroll-receipts').upload(path,file,{contentType:file.type,upsert:false});if(up.error)throw up.error;const {error}=await central.rpc('mimo_record_payroll_payment',{p_payroll_item_id:id,p_receipt_path:path,p_payment_reference:$('#paymentRef').value.trim()||null,p_payment_date:$('#paymentDate').value});if(error){await central.storage.from('payroll-receipts').remove([path]);throw error;}await audit('RECORD_PAYROLL_PAYMENT','payroll',id,{payment_reference:$('#paymentRef').value.trim()||null});closeModal();await refreshAll();toast('Payment recorded. Worker can now view the paysheet and bank receipt.');}catch(e){toast('Payment not recorded: '+e.message);}}
    function printPaysheet(payrollId,employeeId){const item=data.payrollItems.find(x=>x.id===payrollId)||null,emp=data.employees.find(x=>x.id===employeeId)||data.employees.find(x=>x.id===item?.employee_id);if(!emp)return toast('Employee not found.');const key=item?.month_key||payrollMonth,m=payrollMetrics(emp,key),commission=Number(item?.commission_total??m.commission),monthly=Number(item?.monthly_base??m.monthly),daily=Number(item?.daily_rate??m.daily),worked=Number(item?.worked_days??m.workedDays),overtime=Number(item?.overtime_total??m.overtimePay),bonus=Number(item?.bonus||0),deductions=Number(item?.deductions||0),gross=Number(item?.gross_pay??(monthly+worked*daily+commission+overtime+bonus)),net=Number(item?.net_pay??Math.max(0,gross-deductions));const w=window.open('','_blank','width=850,height=900');if(!w)return toast('Allow pop-ups to generate paysheet.');w.document.write(`<!doctype html><html><head><title>MICOMATE Paysheet ${key}</title><style>body{font:14px Arial;padding:36px;color:#18202b}h1{margin:0 0 4px}small{color:#667085}.head{display:flex;justify-content:space-between;border-bottom:2px solid #18202b;padding-bottom:18px}.meta{margin:24px 0;line-height:1.9}.rows{width:100%;border-collapse:collapse}.rows td{padding:12px;border-bottom:1px solid #ddd}.rows td:last-child{text-align:right}.total{font-size:20px;font-weight:bold}.status{margin-top:20px;padding:12px;background:#f1f5f9}@media print{button{display:none}}</style></head><body><div class="head"><div><h1>MICOMATE</h1><small>WORKER PAYSLIP</small></div><div><b>${esc(key)}</b><br><small>${esc(item?.status||'ESTIMATED / NOT GENERATED')}</small></div></div><div class="meta"><b>${esc(emp.full_name)}</b><br>Worker Code: ${esc(emp.worker_code||'—')}<br>Business: ${esc(emp.business_code||'Both')}<br>Orders Assigned: ${Number(item?.order_count??m.orderCount)}<br>Worked Days: ${worked}</div><table class="rows"><tr><td>Monthly Base Salary</td><td>${money(monthly)}</td></tr><tr><td>Worked Days Pay</td><td>${money(worked*daily)}</td></tr><tr><td>Order Commission</td><td>${money(commission)}</td></tr><tr><td>Approved Overtime</td><td>${money(overtime)}</td></tr><tr><td>Bonus</td><td>${money(bonus)}</td></tr><tr><td>Deductions</td><td>− ${money(deductions)}</td></tr><tr class="total"><td>NET SALARY</td><td>${money(net)}</td></tr></table><div class="status">Payment status: <b>${esc(item?.status||'Not paid')}</b>${item?.paid_at?` · Paid on ${new Date(item.paid_at).toLocaleDateString()}`:''}</div><p><small>Generated by MICOMATE Central Business OS.</small></p><button onclick="window.print()">Print / Save as PDF</button></body></html>`);w.document.close();}
    async function openPayrollReceipt(path){try{const {data:d,error}=await central.storage.from('payroll-receipts').createSignedUrl(path,90);if(error)throw error;window.open(d.signedUrl,'_blank','noopener');}catch(e){toast('Receipt could not be opened: '+e.message);}}
    async function workerSaveWaybill(orderId){try{const value=prompt('Enter courier waybill number:');if(value===null)return;const waybill=value.trim();if(!waybill)throw new Error('Waybill number is required.');const {error}=await central.rpc('mimo_worker_set_waybill',{p_order_id:orderId,p_waybill_number:waybill});if(error)throw error;await refreshAll();toast('Waybill saved to your assigned order.');}catch(e){toast('Waybill save failed: '+e.message);}}

    function editDeliverySettings(){const bc=data.businessSettings.find(x=>x.business_code==='BC'),tw=data.businessSettings.find(x=>x.business_code==='TW');$('#modalEyebrow').textContent='BUSINESS FINANCE SETTINGS';$('#modalTitle').textContent='Default delivery charges';$('#modalBody').innerHTML=`<div class="form-grid"><div class="field"><label>BOOKS CORNER DELIVERY CHARGE (LKR)</label><input id="deliveryBC" type="number" min="0" step="0.01" value="${Number(bc?.delivery_charge||0)}"></div><div class="field"><label>TECWISE DELIVERY CHARGE (LKR)</label><input id="deliveryTW" type="number" min="0" step="0.01" value="${Number(tw?.delivery_charge||0)}"></div></div><div class="notice">These are defaults used for profit calculation. An individual order can override the default using its own delivery_cost value.</div><div class="modal-actions"><button class="btn btn-light" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveDeliverySettings()">Save settings</button></div>`;$('#modalBackdrop').classList.add('open');}
    async function saveDeliverySettings(){try{const bc=Number($('#deliveryBC').value||0),tw=Number($('#deliveryTW').value||0);if(!Number.isFinite(bc)||!Number.isFinite(tw)||bc<0||tw<0)throw new Error('Delivery charges must be non-negative amounts.');for(const [business_code,delivery_charge] of [['BC',bc],['TW',tw]]){const {error}=await central.from('mimo_business_settings').upsert({business_code,delivery_charge,updated_at:new Date().toISOString(),updated_by:user.id},{onConflict:'business_code'});if(error)throw error;}await audit('UPDATE_DELIVERY_SETTINGS','finance','BC/TW',{BC:bc,TW:tw});closeModal();await refreshAll();toast('Business delivery charges updated.');}catch(e){toast('Could not save delivery settings: '+e.message);}}

    function finance() {
        const total = data.expenses.reduce((a, x) => a + Number(x.amount || 0), 0);

        return `
            <div class="grid stats">
                ${stat('Recorded expenses', money(total), 'MICOMATE expense ledger')}
                ${stat('Expense entries', data.expenses.length, 'All recorded entries')}
            </div>

            <div class="toolbar">
                <button class="btn btn-primary" onclick="openForm('expense')">＋ Add expense</button>
                <button class="btn btn-light" onclick="editDeliverySettings()">Delivery charge settings</button>
            </div>

            ${table(
            ['DATE', 'CATEGORY', 'DESCRIPTION', 'WEBSITE', 'AMOUNT'],
            data.expenses.map(e => `
                    <tr>
                        <td>${e.expense_date}</td>
                        <td>${esc(e.category)}</td>
                        <td>${esc(e.description || '')}</td>
                        <td>${esc(e.website_code || '—')}</td>
                        <td class="strong">${money(e.amount)}</td>
                    </tr>
                `).join('')
        )}
        `;
    }

    let recipeEditId = null;
    let recipeExistingImageUrl = null;
    function editRecipe(id){const r=data.recipes.find(x=>x.id===id);if(!r)return;openForm('recipe');recipeEditId=id;recipeExistingImageUrl=r.image_url||null;$('#modalTitle').textContent='Edit package recipe';$('#fName').value=r.name||'';$('#fCode').value=r.code||'';$('#fPrice').value=r.selling_price||0;$('#fDeliveryCharge').value=r.delivery_charge??0;$('#fDesc').value=r.description||'';const img=$('#recipeImagePreview');if(img&&r.image_url){img.src=r.image_url;img.style.display='block';}$('#recipeLines').innerHTML='';(r.items||[]).forEach(item=>{const line=recipeLine();$('#recipeLines').insertAdjacentHTML('beforeend',line);const el=$('#recipeLines').lastElementChild;el.querySelector('.rProduct').value=item.stock_item_id||'';el.querySelector('.rQty').value=item.quantity||1;});}

    function recipes() {
        return `
            <div class="toolbar">
                <button class="btn btn-primary" onclick="openForm('recipe')">＋ Create package recipe</button>
            </div>

            ${data.recipes.map(r => `
                <div class="panel">
                    <div class="panel-head">
                        <div>
                            ${r.image_url ? `<img src="${esc(r.image_url)}" alt="" style="width:76px;height:76px;object-fit:cover;border-radius:12px;float:left;margin:0 14px 8px 0">` : ''}<h3>${esc(r.name)} ${r.code ? `<small>(${esc(r.code)})</small>` : ''}</h3>
                            <p>${esc(r.description || 'No description')} · Selling ${money(r.selling_price)} · Delivery ${money(r.delivery_charge||0)}</p>
                        </div>
                        <div class="toolbar"><button class="btn btn-light" onclick="editRecipe('${r.id}')">Edit</button>${pill(r.active ? 'Active' : 'Inactive')}</div>
                    </div>

                    ${table(
            ['ITEM', 'QUANTITY'],
            (r.items || []).map(i => `
                            <tr>
                                <td>${esc(i.stock_item?.name || 'Unknown stock item')}</td>
                                <td>${i.quantity}</td>
                            </tr>
                        `).join('')
        )}
                </div>
            `).join('') || '<div class="empty">No recipes yet. Create exact package combinations before assigning orders.</div>'}
        `;
    }

    function returnsPage() {
        return `
            <div class="toolbar">
                <button class="btn btn-primary" onclick="openForm('return')">＋ Record return</button>
            </div>

            ${table(
            ['DATE', 'WAYBILL', 'QTY', 'REASON'],
            data.returns.map(r => `
                    <tr>
                        <td>${new Date(r.created_at).toLocaleDateString()}</td>
                        <td>${esc(r.waybill_number || '—')}</td>
                        <td>${r.quantity}</td>
                        <td>${esc(r.reason || '')}</td>
                    </tr>
                `).join('')
        )}
        `;
    }

    function worker() {
        const employee=data.employees.find(e=>e.auth_user_id===user?.id);if(!employee)return `<div class="notice">Your worker profile is not linked to this login. Please contact an administrator.</div>`;
        const key=new Date().toISOString().slice(0,7),m=payrollMetrics(employee,key),item=data.payrollItems.find(x=>x.employee_id===employee.id&&x.month_key===key);if(item){m.commission=Number(item.commission_total||0);m.overtimePay=Number(item.overtime_total||0);m.workedDays=Number(item.worked_days??m.workedDays);m.orderCount=Number(item.order_count??m.orderCount);}const expected=item?Number(item.net_pay||0):m.base+m.commission+m.overtimePay;const progress=m.target?Math.min(100,Math.round(m.orderCount/m.target*100)):0;
        const myAttendance=data.attendance.filter(a=>a.employee_id===employee.id&&String(a.work_date||'').startsWith(key));const absent=myAttendance.filter(a=>String(a.status).toLowerCase()==='absent').length;
        const myPayments=(data.payrollPayments||[]).filter(x=>x.employee_id===employee.id);
        return `<div class="grid stats">${stat('Assigned orders',m.orderCount,'This month')}${stat('Target progress',m.target?progress+'%':'Not set',m.target?`${m.orderCount} / ${m.target} orders`:'Ask admin to set a target')}${stat('Worked days',m.workedDays,`${absent} recorded absent days`)}${stat('Expected salary',money(expected),'Current estimate')}</div>
        <div class="grid cards-2"><div class="panel"><div class="panel-head"><div><h3>My monthly performance</h3><p>${esc(employee.full_name)} · ${esc(employee.worker_code||'')}</p></div></div><div class="progress-track"><div class="progress-fill" style="width:${progress}%"></div></div><p>${progress}% of monthly order target</p><p>Assigned orders: <b>${m.orderCount}</b></p><p>Target: <b>${m.target||'Not set'}</b></p></div><div class="panel"><h3>My earnings</h3><p>Monthly base: ${money(item?.monthly_base??m.monthly)}</p><p>Worked days pay: ${money(Number(item?.worked_days??m.workedDays)*Number(item?.daily_rate??m.daily))}</p><p>Order commission: ${money(item?.commission_total??m.commission)}</p><p>Approved overtime: ${money(item?.overtime_total??m.overtimePay)}</p><h2>${money(expected)}</h2><p>${pill(item?.status||'Estimated / Not generated')}</p>${item?`<button class="btn btn-light" onclick="printPaysheet('${item.id}','${employee.id}')">Generate paysheet / PDF</button>`:''}</div></div>
        ${panel('My overtime','Approved and pending overtime sessions.',table(['DATE','TIME','HOURS','AMOUNT','STATUS'],data.overtime.filter(x=>x.employee_id===employee.id&&x.overtime_date?.startsWith(key)).map(x=>`<tr><td>${esc(x.overtime_date)}</td><td>${esc(x.start_time)} – ${esc(x.end_time)}</td><td>${Number(x.hours||0).toFixed(2)}</td><td>${money(x.amount)}</td><td>${pill(x.status)}</td></tr>`).join('')))}
        ${panel('My attendance','This month attendance records.',table(['DATE','CHECK IN','CHECK OUT','STATUS'],myAttendance.map(a=>`<tr><td>${esc(a.work_date)}</td><td>${a.check_in?new Date(a.check_in).toLocaleTimeString():'—'}</td><td>${a.check_out?new Date(a.check_out).toLocaleTimeString():'—'}</td><td>${pill(a.status)}</td></tr>`).join('')))}
        ${panel('Salary history & bank receipts','Your paysheets and payment receipts.',table(['MONTH','ORDERS','WORKED DAYS','NET PAY','STATUS','RECEIPT'],data.payrollItems.filter(x=>x.employee_id===employee.id).map(x=>{const payment=myPayments.find(p=>p.payroll_item_id===x.id);return `<tr><td>${esc(x.month_key)}</td><td>${x.order_count}</td><td>${x.worked_days}</td><td>${money(x.net_pay)}</td><td>${pill(x.status)}</td><td>${payment?.receipt_path?`<button class="btn btn-light btn-sm" onclick="openPayrollReceipt('${esc(payment.receipt_path)}')">View bank receipt</button>`:'—'} <button class="btn btn-light btn-sm" onclick="printPaysheet('${x.id}','${employee.id}')">Paysheet</button></td></tr>`}).join('')))}
        `;
    }

    function access() {
        return `
            <div class="notice">
                Role-based permissions are enforced by Supabase RLS.
                Create worker logins directly from Employees after deploying the secure create-worker-account Edge Function.
            </div>

            ${table(
            ['USER', 'ROLE', 'ACTIVE'],
            profile
                ? [`<tr><td>${esc(user.email)}</td><td>${esc(profile.role)}</td><td>${pill(profile.active ? 'Active' : 'Inactive')}</td></tr>`]
                : ''
        )}
        `;
    }

    function reports() {
        return `
            <div class="grid cards-3">
                ${['orders', 'products', 'expenses', 'employees', 'attendance', 'returns'].map(k => `
                    <div class="panel">
                        <h3>${k[0].toUpperCase() + k.slice(1)}</h3>
                        <p class="muted">Export current MICOMATE records.</p>
                        <button class="btn btn-light" onclick="exportData('${k}')">↓ Export CSV</button>
                    </div>
                `).join('')}
            </div>
        `;
    }

    function settings() {
        return `
            <div class="grid overview-grid">
                <div class="panel">
                    <h3>MICOMATE central project</h3>
                    <p>${esc(cfg.CENTRAL_URL || 'Not configured')}</p>
                    ${pill('Authenticated')}
                </div>

                <div class="panel">
                    <h3>Books Corner connector</h3>
                    <p>${esc(cfg.BOOKS_CORNER_URL || 'Not configured')}</p>
                    ${pill(bc ? 'Connected' : 'Needs setup')}
                    <small>${data.sourceProducts.bc.length} readable products</small>
                </div>

                <div class="panel">
                    <h3>Tecwise connector</h3>
                    <p>${esc(cfg.TECWISE_URL || 'Not configured')}</p>
                    ${pill(tw ? 'Connected' : 'Needs setup')}
                    <small>${data.sourceProducts.tw.length} readable products</small>
                </div>
            </div>

            <div class="notice">
                External projects are read-only from MICOMATE.
                If product reads fail, inspect source RLS policies; do not make sensitive tables public.
                Publishable keys are public identifiers and rely on RLS for security.
            </div>
        `;
    }

    function chartMonthKeys(){return Array.from({length:6},(_,i)=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-(5-i));return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;});}
    function chartMonthLabels(){return chartMonthKeys().map(k=>new Date(`${k}-01T00:00:00`).toLocaleDateString('en-US',{month:'short',year:'2-digit'}));}
    function monthlyOrderCounts(){const keys=chartMonthKeys();const business=overviewBusiness==='all'?null:(overviewBusiness==='bc'?'Books Corner':'Tecwise');return keys.map(k=>data.orders.filter(o=>(!business||o.source===business)&&String(o.created_at||'').slice(0,7)===k).length);}
    function dailyOrderCounts(){const d=new Date(),y=d.getFullYear(),m=d.getMonth(),days=new Date(y,m+1,0).getDate();const business=overviewBusiness==='all'?null:(overviewBusiness==='bc'?'Books Corner':'Tecwise');return Array.from({length:days},(_,i)=>data.orders.filter(o=>(!business||o.source===business)&&String(o.created_at||'').slice(0,10)===`${y}-${String(m+1).padStart(2,'0')}-${String(i+1).padStart(2,'0')}`).length);}

    function chartValues(kind){const keys=chartMonthKeys();const business=overviewBusiness==='all'?null:(overviewBusiness==='bc'?'Books Corner':'Tecwise');const orders=data.orders.filter(o=>!business||o.source===business);const expensesForChart=data.expenses.filter(e=>overviewBusiness==='all'||e.website_code===(overviewBusiness==='bc'?'BC':'TW'));const sales=keys.map(k=>orders.filter(o=>String(o.created_at||'').slice(0,7)===k&&o.recipe_id).reduce((a,o)=>a+Number(data.recipes.find(r=>r.id===o.recipe_id)?.selling_price||0),0));const cashExpenses=keys.map(k=>expensesForChart.filter(e=>String(e.expense_date||'').slice(0,7)===k).reduce((a,e)=>a+Number(e.amount||0),0));const operating=keys.map(k=>expensesForChart.filter(e=>String(e.expense_date||'').slice(0,7)===k&&String(e.category).toLowerCase()!=='stock purchase').reduce((a,e)=>a+Number(e.amount||0),0));const cogs=keys.map(k=>orders.filter(o=>String(o.created_at||'').slice(0,7)===k&&o.recipe_id).reduce((sum,o)=>{const r=data.recipes.find(x=>x.id===o.recipe_id);return sum+(r?.items||[]).reduce((v,i)=>v+Number(i.quantity||0)*Number(i.stock_item?.cost_price||0),0);},0));return kind==='expenses'?cashExpenses:kind==='sales'?sales:sales.map((v,i)=>v-operating[i]-cogs[i]);}


    function render() {
        const f = {
            overview,
            orders,
            inventory,
            websites,
            employees,
            attendance,
            payroll,
            finance,
            reports,
            access,
            settings,
            recipes,
            returns: returnsPage,
            worker
        };

        $('#pageContent').innerHTML = (f[current] || overview)();
        if(current==='overview' && window.Chart){if(window._mimoCharts)window._mimoCharts.forEach(c=>c.destroy());const a=$('#monthlyPerformanceChart'),b=$('#monthlyProfitChart'),c=$('#monthlyOrdersChart'),d=$('#dailyOrdersChart');window._mimoCharts=[];const opts={responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{color:'#aab6cc'}}},scales:{x:{ticks:{color:'#9ba9c0'},grid:{color:'#253248'}},y:{ticks:{color:'#9ba9c0'},grid:{color:'#253248'}}}};if(a)window._mimoCharts.push(new Chart(a,{type:'bar',data:{labels:chartMonthLabels(),datasets:[{label:'Package sales',data:chartValues('sales'),backgroundColor:'#6b8cff'},{label:'Expenses',data:chartValues('expenses'),backgroundColor:'#f0ad65'}]},options:opts}));if(b)window._mimoCharts.push(new Chart(b,{type:'line',data:{labels:chartMonthLabels(),datasets:[{label:'Estimated net profit',data:chartValues('profit'),borderColor:'#4ed6ad',backgroundColor:'#4ed6ad22',tension:.35,fill:true}]},options:opts}));if(c)window._mimoCharts.push(new Chart(c,{type:'bar',data:{labels:chartMonthLabels(),datasets:[{label:'Orders',data:monthlyOrderCounts(),backgroundColor:'#8a7cff',borderRadius:6}]},options:opts}));if(d)window._mimoCharts.push(new Chart(d,{type:'line',data:{labels:Array.from({length:dailyOrderCounts().length},(_,i)=>String(i+1)),datasets:[{label:'Daily orders',data:dailyOrderCounts(),borderColor:'#4ed6ad',backgroundColor:'#4ed6ad22',tension:.3,fill:true}]},options:opts}));}
        $('#overviewBusinessFilter')?.addEventListener('change',e=>{overviewBusiness=e.target.value;render();});
        $('#orderImportSource')?.addEventListener('change',e=>{orderImportSource=e.target.value;});

        $('#pendingCount').textContent =
            data.orders.filter(o => !o.recipe_id).length;

        const q = $('#orderSearch');

        if (q) {
            q.addEventListener('input', () => {
                const term = q.value.toLowerCase();

                document.querySelectorAll('#pageContent tbody tr').forEach(tr => {
                    tr.style.display =
                        tr.innerText.toLowerCase().includes(term) ? '' : 'none';
                });
            });
        }
    }

    function openForm(type) {
        if(type==='recipe'){recipeEditId=null;recipeExistingImageUrl=null;}
        const cfgs = {
            product: [
                'Add inventory item',
                `
                    <div class="field">
                        <label>PRODUCT NAME</label>
                        <input id="fName" required>
                    </div>

                    <div class="form-grid">
                        <div class="field">
                            <label>SKU</label>
                            <input id="fSku">
                        </div>

                        <div class="field">
                            <label>CATEGORY</label>
                            <input id="fCategory">
                        </div>

                        <div class="field">
                            <label>OPENING STOCK</label>
                            <input id="fStock" type="number" min="0" value="0">
                        </div>

                        <div class="field">
                            <label>REORDER LEVEL</label>
                            <input id="fReorder" type="number" min="0" value="5">
                        </div>

                        <div class="field">
                            <label>UNIT COST</label>
                            <input id="fCost" type="number" min="0" value="0">
                        </div>

                        <div class="field">
                            <label>IMAGE URL</label>
                            <input id="fImage">
                        </div>
                    </div>
                `
            ],

            employee: [
                'Add worker',
                `
                    <div class="form-grid">
                        <div class="field">
                            <label>FULL NAME</label>
                            <input id="fName">
                        </div>

                        <div class="field">
                            <label>WORKER CODE</label>
                            <input id="fCode" placeholder="EB35">
                        </div>

                        <div class="field">
                            <label>PHONE</label>
                            <input id="fPhone">
                        </div>

                        <div class="field">
                            <label>ROLE</label>
                            <select id="fRole">
                                <option>Worker</option>
                                <option>Order Manager</option>
                                <option>Stock Manager</option>
                                <option>Manager</option>
                            </select>
                        </div>

                        <div class="field">
                            <label>MONTHLY SALARY</label>
                            <input id="fSalary" type="number" min="0" value="0">
                        </div>
                        <div class="field"><label>PROFIT COMMISSION (%)</label><input id="fCommission" type="number" min="0" max="100" value="0"></div>
                        <div class="field"><label>MONTHLY ORDER TARGET</label><input id="fTarget" type="number" min="0" value="0"></div>
                        <div class="field"><label>BUSINESS</label><select id="fBusiness"><option>Both</option><option>BC</option><option>TW</option></select></div>
                    </div>
                `
            ],

            expense: [
                'Add expense',
                `
                    <div class="form-grid">
                        <div class="field">
                            <label>CATEGORY</label>
                            <input id="fCategory" placeholder="Delivery / Packaging">
                        </div>

                        <div class="field">
                            <label>AMOUNT (LKR)</label>
                            <input id="fAmount" type="number" min="0">
                        </div>

                        <div class="field full">
                            <label>DESCRIPTION</label>
                            <input id="fDesc">
                        </div>

                        <div class="field">
                            <label>WEBSITE</label>
                            <select id="fWebsite">
                                <option value="">General</option>
                                <option>BC</option>
                                <option>TW</option>
                            </select>
                        </div>
                    </div>
                `
            ],

            attendance: [
                'Record attendance',
                `
                    <div class="form-grid">
                        <div class="field">
                            <label>EMPLOYEE</label>
                            <select id="fEmployee">
                                ${data.employees.map(e => `
                                    <option value="${e.id}">${esc(e.full_name)}</option>
                                `).join('')}
                            </select>
                        </div>

                        <div class="field">
                            <label>STATUS</label>
                            <select id="fStatus">
                                <option>Present</option>
                                <option>Late</option>
                                <option>Half Day</option>
                                <option>Absent</option>
                                <option>Leave</option>
                            </select>
                        </div>

                        <div class="field">
                            <label>CHECK IN</label>
                            <input id="fIn" type="time">
                        </div>

                        <div class="field">
                            <label>CHECK OUT</label>
                            <input id="fOut" type="time">
                        </div>

                        <div class="field full">
                            <label>NOTES</label>
                            <input id="fNotes">
                        </div>
                    </div>
                `
            ],

            recipe: [
                'Create package recipe',
                `
                    <div class="form-grid">
                        <div class="field">
                            <label>PACKAGE NAME</label>
                            <input id="fName">
                        </div>

                        <div class="field">
                            <label>PACKAGE CODE</label>
                            <input id="fCode">
                        </div>

                        <div class="field">
                            <label>SELLING PRICE (LKR)</label>
                            <input id="fPrice" type="number" min="0" step="0.01" value="0">
                        </div>
                        <div class="field">
                            <label>PACKAGE DELIVERY CHARGE (LKR)</label>
                            <input id="fDeliveryCharge" type="number" min="0" step="0.01" value="0" placeholder="e.g. 420">
                           
                        </div>

                        <div class="field full">
                            <label>DESCRIPTION</label>
                            <input id="fDesc">
                        </div>
                        <div class="field full"><label>PACKAGE IMAGE</label><input id="recipeImageFile" type="file" accept="image/png,image/jpeg,image/webp" onchange="previewRecipeImage(this.files[0])"><img id="recipeImagePreview" style="display:none;max-width:180px;max-height:140px;object-fit:contain;border-radius:10px"></div>
                    </div>

                    <p><b>Package contents</b></p>
                    <div id="recipeLines">${recipeLine()}</div>

                    <button type="button" class="btn btn-light" onclick="addRecipeLine()">
                        ＋ Add item
                    </button>
                `
            ],

            return: [
                'Record return',
                `
                    <div class="form-grid">
                        <div class="field">
                            <label>WAYBILL</label>
                            <input id="fWaybill">
                        </div>

                        <div class="field">
                            <label>QUANTITY</label>
                            <input id="fQty" type="number" min="1" value="1">
                        </div>
                        <div class="field">
                            <label>RETURN COURIER CHARGE (LKR)</label>
                            <input id="fReturnCharge" type="number" min="0" step="0.01" value="0">
                        </div>

                        <div class="field full">
                            <label>REASON</label>
                            <input id="fReason">
                        </div>
                    </div>
                `
            ]
        };

        const c = cfgs[type];

        if (!c) return;

        $('#modalEyebrow').textContent = 'MICOMATE RECORD';
        $('#modalTitle').textContent = c[0];

        $('#modalBody').innerHTML =
            c[1] +
            `
                <div class="modal-actions">
                    <button class="btn btn-light" onclick="closeModal()">Cancel</button>
                    <button class="btn btn-primary" onclick="saveForm('${type}')">Save</button>
                </div>
            `;

        $('#modalBackdrop').classList.add('open');
    }

    let recipeImagePreviewUrl = null;
    function previewRecipeImage(file){if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>2*1024*1024)return toast('Choose JPG, PNG or WebP under 2 MB.');if(recipeImagePreviewUrl)URL.revokeObjectURL(recipeImagePreviewUrl);recipeImagePreviewUrl=URL.createObjectURL(file);const img=$('#recipeImagePreview');if(img){img.src=recipeImagePreviewUrl;img.style.display='block';}}
    async function uploadRecipeImage(file){if(!file)return null;const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';const path=`recipes/${crypto.randomUUID()}.${ext}`;const {data:up,error}=await central.storage.from('recipe-images').upload(path,file,{contentType:file.type,upsert:false,cacheControl:'31536000'});if(error)throw error;return central.storage.from('recipe-images').getPublicUrl(up.path).data.publicUrl;}

    function getRecipeInventoryItems(){return bcStockItems||[];}
    function recipeLine(){const opts=getRecipeInventoryItems().map(p=>`<option value="${esc(String(p.id))}">${esc(p.name)}${p.category?` — ${esc(p.category)}`:''}</option>`).join('');return `<div class="form-grid recipe-line" style="margin:8px 0;align-items:end"><div class="field"><label>BOOKS CORNER STOCK ITEM</label><input class="rProductSearch" type="search" placeholder="Search stock items..." oninput="searchRecipeItems(this)"><select class="rProduct"><option value="">Select a stock item</option>${opts}</select></div><div class="field"><label>QUANTITY</label><input class="rQty" type="number" min="1" step="1" value="1"></div><div class="field"><button type="button" class="btn btn-light" onclick="this.closest('.recipe-line').remove()">Remove</button></div></div>`;}
    function searchRecipeItems(input){const line=input.closest('.recipe-line');if(!line)return;const select=line.querySelector('.rProduct'),q=input.value.trim().toLocaleLowerCase(),prev=select.value;const matches=getRecipeInventoryItems().filter(p=>[p.name,p.category,p.sku,p.description,p.id].filter(Boolean).join(' ').toLocaleLowerCase().includes(q));select.innerHTML='<option value="">Select a stock item</option>'+matches.map(p=>`<option value="${esc(String(p.id))}">${esc(p.name)}${p.category?` — ${esc(p.category)}`:''}</option>`).join('');if(matches.some(p=>String(p.id)===prev))select.value=prev;}

    function addRecipeLine() {
        $('#recipeLines').insertAdjacentHTML('beforeend', recipeLine());
    }

    window.searchRecipeItems = searchRecipeItems;

    function closeModal() {
        $('#modalBackdrop').classList.remove('open');
    }

    async function audit(action, entity, id, details = {}) {
        await central.from('mimo_audit_logs').insert({
            actor: user.id,
            action,
            entity,
            entity_id: String(id || ''),
            details
        });
    }

    async function saveForm(t) {
        try {
            let payload, table;

            if (t === 'product') {
                table = 'mimo_products';

                payload = {
                    name: $('#fName').value.trim(),
                    sku: $('#fSku').value.trim() || null,
                    category: $('#fCategory').value.trim() || null,
                    stock: +$('#fStock').value,
                    reorder_level: +$('#fReorder').value,
                    unit_cost: +$('#fCost').value,
                    image_url: $('#fImage').value.trim() || null
                };
            }

            if (t === 'employee') {
                table = 'mimo_employees';

                payload = {
                    full_name: $('#fName').value.trim(),
                    worker_code: $('#fCode').value.trim() || null,
                    phone: $('#fPhone').value.trim(),
                    role: $('#fRole').value,
                    monthly_salary: +$('#fSalary').value,
                    commission_rate: +($('#fCommission')?.value||0),
                    monthly_order_target: +($('#fTarget')?.value||0),
                    business_code: $('#fBusiness')?.value||'Both'
                };
            }

            if (t === 'expense') {
                table = 'mimo_expenses';

                payload = {
                    category: $('#fCategory').value.trim(),
                    amount: +$('#fAmount').value,
                    description: $('#fDesc').value,
                    website_code: $('#fWebsite').value || null,
                    actor: user.id
                };
            }

            if (t === 'attendance') {
                table = 'mimo_attendance';

                const date = today;
                const ci = $('#fIn').value;
                const co = $('#fOut').value;

                payload = {
                    employee_id: $('#fEmployee').value,
                    work_date: date,
                    check_in: ci ? `${date}T${ci}:00+05:30` : null,
                    check_out: co ? `${date}T${co}:00+05:30` : null,
                    status: $('#fStatus').value,
                    notes: $('#fNotes').value
                };
            }

            if (t === 'recipe') {
                const name=$('#fName').value.trim(); if(!name) throw new Error('Enter a package name.');
                const packageDelivery=Number($('#fDeliveryCharge').value||0);if(!Number.isFinite(packageDelivery)||packageDelivery<0)throw new Error('Package delivery charge must be a valid non-negative amount.');
                const lines=[...document.querySelectorAll('.recipe-line')].map(x=>({stock_item_id:x.querySelector('.rProduct').value,quantity:Number(x.querySelector('.rQty').value)})).filter(x=>x.stock_item_id);
                if(!lines.length) throw new Error('Add at least one Books Corner stock item.');
                if(lines.some(x=>!Number.isInteger(x.quantity)||x.quantity<1)) throw new Error('Enter valid item quantities.');
                const imageFile=$('#recipeImageFile')?.files?.[0]||null; const imageUrl=imageFile?await uploadRecipeImage(imageFile):(recipeExistingImageUrl||null);
                let r, error;
                if(recipeEditId){const result=await central.from('mimo_package_recipes').update({name,code:$('#fCode').value.trim()||null,selling_price:Number($('#fPrice').value||0),delivery_charge:Number($('#fDeliveryCharge').value||0),description:$('#fDesc').value.trim(),image_url:imageUrl}).eq('id',recipeEditId).select().single();r=result.data;error=result.error;if(error)throw error;const del=await central.from('mimo_recipe_items').delete().eq('recipe_id',r.id);if(del.error)throw del.error;}
                else {const result=await central.from('mimo_package_recipes').insert({name,code:$('#fCode').value.trim()||null,selling_price:Number($('#fPrice').value||0),delivery_charge:Number($('#fDeliveryCharge').value||0),description:$('#fDesc').value.trim(),image_url:imageUrl}).select().single();r=result.data;error=result.error;if(error)throw error;}
                const ins=await central.from('mimo_recipe_items').insert(lines.map(x=>({recipe_id:r.id,stock_item_id:x.stock_item_id,quantity:x.quantity})));if(ins.error)throw ins.error;
                await audit(recipeEditId?'UPDATE_RECIPE':'CREATE_RECIPE','recipe',r.id);recipeEditId=null;recipeExistingImageUrl=null;closeModal();await refreshAll();toast('Recipe saved. Stock was not changed.');return;
            }

            if (t === 'return') {
                const restock = false;
                const qty = +$('#fQty').value;

                payload = {
                    waybill_number: $('#fWaybill').value,
                    product_id: null,
                    quantity: qty,
                    return_charge: Math.max(0, Number($('#fReturnCharge')?.value || 0)),
                    reason: $('#fReason').value,
                    restocked: restock,
                    actor: user.id
                };

                const { data: r, error } = await central
                    .from('mimo_returns')
                    .insert(payload)
                    .select()
                    .single();

                if (error) throw error;

                // Return logging is independent of inventory; stock is not adjusted here.

                await audit('CREATE_RETURN', 'return', r.id, {
                    restocked: restock
                });

                closeModal();
                await refreshAll();
                toast('Return recorded.');
                return;
            }

            if (t !== 'attendance' && !payload.name && !payload.full_name && !payload.category) {
                throw new Error('Please complete required fields.');
            }

            const insertQuery = central.from(table).insert(payload);
            const { data: r, error } = await (table === 'mimo_employees'
                ? insertQuery.select('id,full_name,worker_code,phone,role,monthly_salary,active,auth_user_id,created_at,daily_rate,monthly_order_target,business_code').single()
                : insertQuery.select().single());

            if (error) throw error;

            await audit('CREATE', table, r.id);

            closeModal();
            await refreshAll();
            toast('Saved successfully.');

        } catch (e) {
            toast('Save failed: ' + e.message);
        }
    }

    async function importExcel(file) {
        try {
            const buf = await file.arrayBuffer();
            const wb = XLSX.read(buf, { type: 'array' });
            const sheet = wb.Sheets[wb.SheetNames[0]];

            const records = XLSX.utils.sheet_to_json(sheet, {
                defval: ''
            });

            if (!records.length) {
                throw new Error('No rows found in the first worksheet.');
            }

            const mapped = records.map(r => ({
                source: orderImportSource,
                waybill_number: String(r.waybill_number || '').trim(),
                order_no: String(r.order_no || ''),
                customer_name: String(r.customer_name || ''),
                customer_phone: String(r.customer_phone || ''),
                customer_secondary_phone: String(r.customer_secondary_phone || ''),
                customer_address: String(r.customer_address || ''),
                customer_email: String(r.customer_email || ''),
                cod: parseOrderMoney(r.cod),
                destination_city: String(r.destination_city || ''),
                weight: Number(r.weight || 0) || null,
                description: String(r.description || ''),
                remark: String(r.remark || ''),
                worker_code: findWorkerCodeInDescription(r.description) || (String(r.description || '').match(/\b[A-Z]{2,5}[- ]?\d{2,6}\b/i) || [])[0]?.replace(/[ -]/g,'').toUpperCase() || null
            })).filter(x => x.waybill_number);

            if (!mapped.length) {
                throw new Error('No waybill_number values found.');
            }

            const { data: inserted, error } = await central
                .from('mimo_orders')
                .upsert(mapped, {
                    onConflict: 'waybill_number',
                    ignoreDuplicates: true
                })
                .select();

            if (error) throw error;

            await audit('IMPORT_ORDERS', 'orders', 'excel', {
                rows: mapped.length,
                inserted: inserted?.length || 0
            });

            await refreshAll();
            const ids=new Set((inserted||[]).map(x=>x.id));
            const autoAssigned=await autoAssignImportedOrders(data.orders.filter(x=>ids.has(x.id)));
            if(autoAssigned.recipes||autoAssigned.workers) await refreshAll();
            toast(`${inserted?.length||0} orders imported; ${autoAssigned.recipes} recipes matched by COD price and ${autoAssigned.workers} workers assigned by description code. Unmatched orders need review.`);

        } catch (e) {
            toast('Import failed: ' + e.message);
        }
    }

    function assignmentManualLine(){
        const items=getRecipeInventoryItems();
        return `<div class="form-grid assign-manual-line" style="align-items:end;margin:8px 0"><div class="field"><label>STOCK ITEM</label><select class="assign-stock-item"><option value="">Select item</option>${items.map(x=>`<option value="${esc(String(x.id))}">${esc(x.name)} · Available ${Number(x.quantity||0)}</option>`).join('')}</select></div><div class="field"><label>QTY</label><input class="assign-stock-qty" type="number" min="1" step="1" value="1"></div><div class="field"><button type="button" class="btn btn-light" onclick="this.closest('.assign-manual-line').remove()">Remove</button></div></div>`;
    }
    function addAssignmentManualLine(){const box=$('#assignManualItems');if(box)box.insertAdjacentHTML('beforeend',assignmentManualLine());}
    async function assignOrder(id){
        const o=data.orders.find(x=>String(x.id)===String(id));
        if(!o){toast('Order not found. Refresh the page and try again.');return;}
        const code=o.worker_code||'';
        const worker=data.employees.find(e=>normalizeWorkerCode(e.worker_code)===normalizeWorkerCode(code));
        const autoRecipe=findRecipeForOrder(o);
        const selectedRecipe=o.recipe_id||autoRecipe?.id||'';
        $('#modalEyebrow').textContent='ORDER & STOCK ASSIGNMENT';
        $('#modalTitle').textContent=`Assign ${o.waybill_number||o.order_no||'order'}`;
        $('#modalBody').innerHTML=`
          <div class="notice">Select the worker and package recipe. If no recipe matches, leave it blank and manually select the stock items below. Stock is deducted only once, after the database confirms the assignment.</div>
          <div class="field"><label>PACKAGE RECIPE</label><select id="assignRecipe"><option value="">No recipe / manual item selection</option>${data.recipes.filter(r=>r.active).map(r=>`<option value="${r.id}" ${selectedRecipe===r.id?'selected':''}>${esc(r.name)} ${r.code?`(${esc(r.code)})`:''} · Rs. ${Number(r.selling_price||0).toLocaleString('en-LK')}</option>`).join('')}</select></div>
          <div class="field"><label>WORKER</label><select id="assignWorker"><option value="">Unassigned</option>${data.employees.filter(e=>e.active).map(e=>`<option value="${e.id}" ${worker?.id===e.id||o.assigned_employee===e.id?'selected':''}>${esc(e.full_name)} — ${esc(e.worker_code||'')}</option>`).join('')}</select></div>
          <div class="form-grid"><div class="field"><label>DELIVERY CHARGE (LKR)</label><input id="assignDeliveryCost" type="number" min="0" step="0.01" value="${o.delivery_cost==null?'':Number(o.delivery_cost)}"></div><div class="field"><label>OTHER DIRECT COSTS (LKR)</label><input id="assignOtherCosts" type="number" min="0" step="0.01" value="${Number(o.other_direct_costs||0)}"></div></div>
          <div class="field"><label>MANUAL STOCK ITEMS (use only when no recipe is selected)</label><div id="assignManualItems"></div><button type="button" class="btn btn-light" onclick="addAssignmentManualLine()">＋ Add stock item</button></div>
          <div class="field"><label>ORDER DESCRIPTION</label><textarea readonly rows="3">${esc(o.description||'')}</textarea></div>
          ${o.stock_deducted?'<div class="notice">Stock has already been deducted for this order. You can change the worker, but the package recipe cannot be changed and stock will not be deducted again.</div>':''}
          <div class="modal-actions"><button class="btn btn-light" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveOrderAssignment('${o.id}')">Save assignment & deduct stock</button></div>`;
        $('#modalBackdrop').classList.add('open');
    }
    async function saveOrderAssignment(id){
        try{
            const recipeId=$('#assignRecipe').value||null,employeeId=$('#assignWorker').value||null;
            const deliveryRaw=$('#assignDeliveryCost').value.trim(),other=Number($('#assignOtherCosts').value||0);
            const order=data.orders.find(x=>String(x.id)===String(id));
            const selectedRecipe=recipeId?data.recipes.find(r=>String(r.id)===String(recipeId)):null;
            const businessCode=order?.source==='Books Corner'?'BC':order?.source==='Tecwise'?'TW':null;
            const businessDefault=Number(data.businessSettings.find(x=>x.business_code===businessCode)?.delivery_charge||0);
            const delivery=deliveryRaw===''?(selectedRecipe?.delivery_charge!=null?Number(selectedRecipe.delivery_charge):businessDefault):Number(deliveryRaw);
            if((delivery!==null&&(!Number.isFinite(delivery)||delivery<0))||!Number.isFinite(other)||other<0)throw new Error('Direct costs must be valid non-negative amounts.');
            const manualItems=[...document.querySelectorAll('.assign-manual-line')].map(line=>({item_id:line.querySelector('.assign-stock-item').value,quantity:Number(line.querySelector('.assign-stock-qty').value)})).filter(x=>x.item_id);
            if(!recipeId&&!manualItems.length&&data.orders.find(x=>String(x.id)===String(id))?.source!=='Tecwise')throw new Error('Select a package recipe or add manual stock items.');
            if(recipeId&&manualItems.length)throw new Error('Choose either a package recipe OR manual stock items, not both.');
            if(manualItems.some(x=>!Number.isInteger(x.quantity)||x.quantity<1))throw new Error('Manual stock quantities must be whole numbers greater than zero.');
            const {data:result,error}=await central.rpc('mimo_assign_order_and_deduct_stock',{
                p_order_id:id,p_recipe_id:recipeId,p_employee_id:employeeId,p_delivery_cost:delivery,p_other_direct_costs:other,p_manual_items:manualItems
            });
            if(error)throw error;
            await audit('ASSIGN_ORDER','order',id,{recipe_id:recipeId,employee_id:employeeId,delivery_cost:delivery,other_direct_costs:other,result});
            closeModal();await refreshAll();toast(result?.stock_deducted?'Assignment saved and recipe stock deducted.':'Assignment saved. No stock deduction was required.');
        }catch(e){toast('Assignment failed: '+(e.message||String(e)));}
    }


    function normalizeMatch(v){return String(v||'').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();}
    function parseOrderMoney(value){
        if(typeof value==='number'&&Number.isFinite(value))return value;
        const cleaned=String(value??'').replace(/[^0-9.\-]/g,'');
        const n=Number(cleaned);return Number.isFinite(n)?n:0;
    }
    function normalizeWorkerCode(value){return String(value||'').toUpperCase().replace(/[^A-Z0-9]/g,'');}
    function findWorkerCodeInDescription(description){
        const text=normalizeWorkerCode(description);
        if(!text)return null;
        const known=data.employees.filter(e=>e.active&&e.worker_code).sort((a,b)=>String(b.worker_code).length-String(a.worker_code).length);
        const found=known.find(e=>text.includes(normalizeWorkerCode(e.worker_code)));
        return found?String(found.worker_code).toUpperCase().trim():null;
    }
    function findRecipeForOrder(o){
        if(o.source==='Tecwise')return null;
        const cod=parseOrderMoney(o.cod);
        if(cod<=0)return null;
        // Package identity is determined by the imported COD/price, not by worker code or description.
        const priceHits=data.recipes.filter(r=>r.active&&Math.abs(parseOrderMoney(r.selling_price)-cod)<0.005);
        return priceHits.length===1?priceHits[0]:null;
    }
    async function autoAssignImportedOrders(rows){
        let recipeCount=0,workerCount=0;
        for(const o of rows){
            const recipe=o.recipe_id?null:findRecipeForOrder(o);
            const code=findWorkerCodeInDescription(o.description)||o.worker_code||null;
            const employee=code?data.employees.find(e=>e.active&&normalizeWorkerCode(e.worker_code)===normalizeWorkerCode(code)):null;
            const patch={updated_at:new Date().toISOString()};
            if(recipe)patch.recipe_id=recipe.id;
            if(employee){patch.worker_code=String(employee.worker_code).toUpperCase();patch.assigned_employee=employee.id;}
            else if(code&&!o.worker_code)patch.worker_code=String(code).toUpperCase();
            if(!recipe&&!employee&&(!code||o.worker_code))continue;
            const {error}=await central.from('mimo_orders').update(patch).eq('id',o.id);
            if(error)console.error('Order auto-assignment failed',o.waybill_number,error);
            else {if(recipe)recipeCount++;if(employee)workerCount++;}
        }
        return {recipes:recipeCount,workers:workerCount};
    }
    async function autoMatchAllOrders(){try{const result=await autoAssignImportedOrders(data.orders.filter(o=>!o.recipe_id||!o.assigned_employee));await refreshAll();toast(`${result.recipes} recipes matched by COD price; ${result.workers} workers assigned by description code. Unmatched orders remain for review.`);}catch(e){toast('Auto matching failed: '+e.message);}}
    function toggleOrderSelection(id, checked){
        const key=String(id);
        if(checked)selectedOrderIds.add(key);else selectedOrderIds.delete(key);
        const count=$('#selectedOrderCount');if(count)count.textContent=String(selectedOrderIds.size);
        const master=document.querySelector('#pageContent thead input[type=checkbox]');
        if(master){master.checked=data.orders.length>0&&data.orders.every(o=>selectedOrderIds.has(String(o.id)));master.indeterminate=!master.checked&&data.orders.some(o=>selectedOrderIds.has(String(o.id)));}
    }
    function toggleAllOrders(checked){
        data.orders.forEach(o=>{const id=String(o.id);if(checked)selectedOrderIds.add(id);else selectedOrderIds.delete(id);});
        document.querySelectorAll('#pageContent tbody input[type=checkbox]').forEach(el=>{el.checked=checked;});
        const count=$('#selectedOrderCount');if(count)count.textContent=String(selectedOrderIds.size);
    }
    async function bulkDeleteOrders(){
        const ids=[...selectedOrderIds].filter(id=>data.orders.some(o=>String(o.id)===id));
        if(!ids.length){toast('Select at least one order first.');return;}
        const selected=ids.map(id=>data.orders.find(o=>String(o.id)===id)).filter(Boolean);
        const labels=selected.map(o=>o.waybill_number||o.order_no||o.id);
        const preview=labels.slice(0,8).join(', ')+(labels.length>8?`, and ${labels.length-8} more`: '');
        if(!confirm(`Permanently delete ${ids.length} selected order(s)?\n\n${preview}\n\nThis cannot be undone.`))return;
        try{
            for(let i=0;i<ids.length;i+=100){
                const batch=ids.slice(i,i+100);
                const {error}=await central.from('mimo_orders').delete().in('id',batch);
                if(error)throw error;
            }
            for(const o of selected)await audit('DELETE_ORDER','order',o.id,{waybill_number:o.waybill_number||o.order_no||null,bulk:true});
            selectedOrderIds.clear();
            await refreshAll();
            toast(`${ids.length} order(s) deleted successfully.`);
        }catch(e){
            toast('Bulk delete failed: '+e.message);
            await refreshAll();
        }
    }
    async function deleteOrder(id){const o=data.orders.find(x=>x.id===id);if(!o)return;const label=o.waybill_number||o.order_no||o.id;if(!confirm(`Delete order ${label}? This cannot be undone.`))return;try{const {error}=await central.from('mimo_orders').delete().eq('id',id);if(error)throw error;await audit('DELETE_ORDER','order',id,{waybill_number:label});await refreshAll();toast(`Order ${label} deleted.`);}catch(e){toast('Delete failed: '+e.message);}}
    function openManualOrderForm(workerCode=''){ $('#modalEyebrow').textContent='MANUAL ORDER';$('#modalTitle').textContent='Add order record';$('#modalBody').innerHTML=`<div class="form-grid"><div class="field"><label>WAYBILL NUMBER</label><input id="moWaybill" required></div><div class="field"><label>ORDER NUMBER</label><input id="moOrderNo"></div><div class="field"><label>CUSTOMER NAME</label><input id="moCustomer"></div><div class="field"><label>PHONE</label><input id="moPhone"></div><div class="field"><label>SECONDARY PHONE</label><input id="moPhone2"></div><div class="field"><label>CITY</label><input id="moCity"></div><div class="field full"><label>ADDRESS</label><textarea id="moAddress"></textarea></div><div class="field"><label>COD (LKR)</label><input id="moCod" type="number" min="0" value="0"></div><div class="field"><label>WEIGHT</label><input id="moWeight" type="number" min="0" step="0.001"></div><div class="field"><label>BUSINESS</label><select id="moSource"><option>Books Corner</option><option>Tecwise</option><option>Manual</option></select></div><div class="field"><label>WORKER CODE</label><input id="moWorker" placeholder="EB35" value="${esc(workerCode)}"></div><div class="field full"><label>DESCRIPTION / PACKAGE DETAILS</label><textarea id="moDescription"></textarea></div><div class="field full"><label>REMARK</label><input id="moRemark"></div></div><div class="modal-actions"><button class="btn btn-light" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveManualOrder()">Save order</button></div>`;$('#modalBackdrop').classList.add('open');}
    async function saveManualOrder(){try{const waybill=$('#moWaybill').value.trim();if(!waybill&&!$('#moOrderNo').value.trim())throw new Error('Enter a waybill number or order number.');const workerCode=$('#moWorker').value.trim().toUpperCase();const employee=data.employees.find(e=>(e.worker_code||'').toUpperCase()===workerCode);const payload={source:$('#moSource').value||'Manual',waybill_number:waybill,order_no:$('#moOrderNo').value.trim(),customer_name:$('#moCustomer').value.trim(),customer_phone:$('#moPhone').value.trim(),customer_secondary_phone:$('#moPhone2').value.trim(),customer_address:$('#moAddress').value.trim(),cod:Number($('#moCod').value||0),destination_city:$('#moCity').value.trim(),weight:Number($('#moWeight').value)||null,worker_code:workerCode||null,description:$('#moDescription').value.trim(),remark:$('#moRemark').value.trim()};const {data:row,error}=await central.from('mimo_orders').insert(payload).select().single();if(error)throw error;const recipe=row.source==='Tecwise'?null:findRecipeForOrder(row);if(recipe||employee){const patch={stock_deducted:false};if(recipe)patch.recipe_id=recipe.id;if(employee)patch.assigned_employee=employee.id;await central.from('mimo_orders').update(patch).eq('id',row.id);}closeModal();await refreshAll();toast(recipe?'Manual order saved and exact recipe auto-assigned.':'Manual order saved for manual review.');}catch(e){toast('Order save failed: '+e.message);}}


    function openStockPurchase() {
        if (!data.products.length) {
            return toast('Add an inventory item first.');
        }

        $('#modalEyebrow').textContent = 'INVENTORY INWARD';
        $('#modalTitle').textContent = 'Record stock purchase';

        $('#modalBody').innerHTML = `
        <div class="form-grid">
            <div class="field full">
                <label>SEARCH INVENTORY ITEM</label>
                <input id="purchaseSearch" type="search"
                    placeholder="Search item name or SKU..."
                    oninput="filterPurchaseItems(this.value)">

                <select id="purchaseProduct">
                    <option value="">Select inventory item</option>
                    ${data.products.map(p => `
                        <option value="${esc(String(p.id))}">
                            ${esc(p.name)} — Stock: ${p.stock}
                        </option>
                    `).join('')}
                </select>
            </div>

            <div class="field">
                <label>QUANTITY PURCHASED</label>
                <input id="purchaseQty" type="number"
                    min="1" placeholder="e.g. 100"
                    oninput="updatePurchaseTotal()">
            </div>

            <div class="field">
                <label>UNIT COST (LKR)</label>
                <input id="purchaseUnitCost" type="number"
                    min="0" step="0.01"
                    placeholder="e.g. 25"
                    oninput="updatePurchaseTotal()">
            </div>

            <div class="field">
                <label>TOTAL COST</label>
                <input id="purchaseTotal" readonly value="Rs. 0.00">
            </div>

            <div class="field">
                <label>PURCHASE DATE</label>
                <input id="purchaseDate" type="date" value="${today}">
            </div>

            <div class="field">
                <label>SUPPLIER / SHOP</label>
                <input id="purchaseSupplier" placeholder="Supplier name">
            </div>

            <div class="field full">
                <label>NOTES</label>
                <input id="purchaseNotes" placeholder="Invoice number or notes">
            </div>
        </div>

        <div class="notice">
            Purchased quantity will be added to MICOMATE inventory.
        </div>

        <div class="modal-actions">
            <button class="btn btn-light" onclick="closeModal()">Cancel</button>
            <button class="btn btn-primary" id="savePurchaseBtn"
                onclick="saveStockPurchase()">
                Save purchase & add stock
            </button>
        </div>
    `;

        $('#modalBackdrop').classList.add('open');
    }

    function filterPurchaseItems(query) {
        const select = $('#purchaseProduct');
        const q = String(query || '').trim().toLowerCase();
        const previous = select.value;

        const matches = data.products.filter(p =>
            [p.name, p.sku, p.category]
                .filter(Boolean)
                .join(' ')
                .toLowerCase()
                .includes(q)
        );

        select.innerHTML =
            '<option value="">Select inventory item</option>' +
            matches.map(p => `
            <option value="${esc(String(p.id))}">
                ${esc(p.name)} — Stock: ${p.stock}
            </option>
        `).join('');

        if (matches.some(p => String(p.id) === previous)) {
            select.value = previous;
        }
    }

    function updatePurchaseTotal() {
        const qty = Number($('#purchaseQty')?.value || 0);
        const cost = Number($('#purchaseUnitCost')?.value || 0);

        if ($('#purchaseTotal')) {
            $('#purchaseTotal').value =
                'Rs. ' + (qty * cost).toLocaleString('en-LK', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2
                });
        }
    }

    async function saveStockPurchase() {
        const button = $('#savePurchaseBtn');

        try {
            const id = $('#purchaseProduct').value;
            const product = data.products.find(
                p => String(p.id) === String(id)
            );

            const qty = Number($('#purchaseQty').value);
            const unitCost = Number($('#purchaseUnitCost').value);
            const date = $('#purchaseDate').value || today;
            const supplier = $('#purchaseSupplier').value.trim();
            const notes = $('#purchaseNotes').value.trim();

            if (!product) throw new Error('Select an inventory item.');
            if (!Number.isInteger(qty) || qty <= 0)
                throw new Error('Enter a valid quantity.');
            if (!Number.isFinite(unitCost) || unitCost < 0)
                throw new Error('Enter a valid unit cost.');

            button.disabled = true;
            button.textContent = 'Saving...';

            const oldStock = Number(product.stock || 0);
            const oldCost = Number(product.unit_cost || 0);
            const newStock = oldStock + qty;

            // Calculate weighted average purchase cost
            const averageCost = newStock > 0
                ? ((oldStock * oldCost) + (qty * unitCost)) / newStock
                : unitCost;

            const { error: updateError } = await central
                .from('mimo_products')
                .update({
                    stock: newStock,
                    unit_cost: Number(averageCost.toFixed(2)),
                    updated_at: new Date().toISOString()
                })
                .eq('id', product.id);

            if (updateError) throw updateError;

            const { error: movementError } = await central
                .from('mimo_inventory_movements')
                .insert({
                    product_id: product.id,
                    movement_type: 'PURCHASE',
                    quantity: qty,
                    reference: supplier || 'Stock purchase',
                    notes: [
                        `Purchase date: ${date}`,
                        `Unit cost: Rs. ${unitCost.toFixed(2)}`,
                        `Total: Rs. ${(qty * unitCost).toFixed(2)}`,
                        notes
                    ].filter(Boolean).join(' | '),
                    actor: user.id
                });

            if (movementError) throw movementError;
            const totalPurchase=Number((qty*unitCost).toFixed(2));
            const expenseResult=await central.from('mimo_expenses').insert({expense_date:date,category:'Stock Purchase',description:`${product.name} × ${qty}${supplier?' · '+supplier:''}${notes?' · '+notes:''}`,amount:totalPurchase,website_code:'BC',actor:user.id});
            if(expenseResult.error) throw expenseResult.error;

            await audit('STOCK_PURCHASE', 'product', product.id, {
                quantity: qty,
                unit_cost: unitCost,
                total_cost: qty * unitCost,
                supplier,
                purchase_date: date,
                stock_before: oldStock,
                stock_after: newStock,
                average_unit_cost: Number(averageCost.toFixed(2))
            });

            closeModal();
            await refreshAll();
            nav('inventory');

            toast(`${qty} units added to ${product.name}.`);

        } catch (e) {
            toast('Purchase failed: ' + e.message);

            if (button) {
                button.disabled = false;
                button.textContent = 'Save purchase & add stock';
            }
        }
    }


    async function adjustStock(id) {
        const p = data.products.find(x => x.id === id);

        const val = prompt(`New stock quantity for ${p.name}`, p.stock);

        if (val === null) return;

        const n = Number(val);

        if (!Number.isInteger(n) || n < 0) {
            return toast('Enter a valid non-negative whole number.');
        }

        try {
            const diff = n - p.stock;

            const { error } = await central
                .from('mimo_products')
                .update({
                    stock: n,
                    updated_at: new Date().toISOString()
                })
                .eq('id', id);

            if (error) throw error;

            if (diff) {
                await central.from('mimo_inventory_movements').insert({
                    product_id: id,
                    movement_type: 'ADJUST',
                    quantity: Math.abs(diff),
                    reference: 'Manual adjustment',
                    notes: `Stock adjusted from ${p.stock} to ${n}`,
                    actor: user.id
                });
            }

            await audit('ADJUST_STOCK', 'product', id, {
                from: p.stock,
                to: n
            });

            await refreshAll();

        } catch (e) {
            toast(e.message);
        }
    }

    async function createWorkerAccount(employeeId){
        const e=data.employees.find(x=>x.id===employeeId);
        if(!e)return toast('Worker not found.');
        $('#modalEyebrow').textContent='WORKER LOGIN';
        $('#modalTitle').textContent=`Create account · ${e.full_name}`;
        $('#modalBody').innerHTML=`
            <div class="notice">Worker signs in using this email address and password. No phone login, SMS, OTP or Twilio account is required.</div>
            <div class="field"><label>WORKER EMAIL ADDRESS</label><input id="workerAccountEmail" type="email" value="${esc(e.email||'')}" placeholder="worker@example.com" autocomplete="email" required></div>
            <div class="field"><label>TEMPORARY PASSWORD</label><input id="workerAccountPassword" type="password" minlength="8" autocomplete="new-password" placeholder="At least 8 characters"></div>
            <div class="modal-actions"><button class="btn btn-light" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="submitWorkerAccount('${e.id}')">Create / reset account</button></div>`;
        $('#modalBackdrop').classList.add('open');
    }

    async function submitWorkerAccount(id){
        try{
            const email=$('#workerAccountEmail').value.trim().toLowerCase();
            const password=$('#workerAccountPassword').value;
            if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))throw new Error('Enter a valid worker email address.');
            if(password.length<8)throw new Error('Password must be at least 8 characters.');
            const {data:r,error}=await central.functions.invoke('create-worker-account',{body:{employee_id:id,email,password}});
            if(error){
                let detail=error.message||'Edge Function request failed';
                try{const ctx=error.context;if(ctx?.json){const body=await ctx.json();detail=body.details||body.error||detail;}}catch(_){}
                throw new Error(detail);
            }
            if(r?.error)throw new Error(r.details||r.error);
            closeModal();
            await refreshAll();
            toast('Worker account created. Worker can sign in using email and password.');
        }catch(e){toast('Worker account failed: '+e.message);}
    }

    function verifyWaybill() {
        const code = $('#workerCode').value.trim().toUpperCase();
        const way = $('#workerWaybill').value.trim();

        const e = data.employees.find(x =>
            (x.worker_code || '').toUpperCase() === code
        );

        const o = data.orders.find(x => x.waybill_number === way);
        const out = $('#workerResult');

        if (!e || !o || o.worker_code?.toUpperCase() !== code) {
            out.innerHTML = `
                <div class="notice">
                    No matching assignment found. Check the worker code and waybill.
                </div>
            `;
            return;
        }

        out.innerHTML = `
            <div class="panel">
                <h3>${esc(o.customer_name || 'Customer')}</h3>
                <p>Waybill: <b>${esc(o.waybill_number)}</b></p>
                <p>Worker: ${esc(e.full_name)} (${esc(code)})</p>
                <p>Address: ${esc(o.customer_address || '—')}</p>
                <p>City: ${esc(o.destination_city || '—')}</p>
                <p>Package: ${esc(data.recipes.find(r => r.id === o.recipe_id)?.name || 'Not assigned')}</p>
                <p>COD: <b>${money(o.cod)}</b></p>
            </div>
        `;
    }

    function exportData(kind) {
        const arr =
            kind === 'orders' ? data.orders :
                kind === 'products' ? bcStockItems :
                    kind === 'expenses' ? data.expenses :
                        kind === 'employees' ? data.employees :
                            kind === 'attendance' ? data.attendance :
                                kind === 'returns' ? data.returns :
                                    data.orders;

        const keys = [...new Set(arr.flatMap(x => Object.keys(x)))];

        const csv = [
            keys.join(','),
            ...arr.map(x =>
                keys.map(k =>
                    '"' + String(x[k] ?? '').replaceAll('"', '""') + '"'
                ).join(',')
            )
        ].join('\n');

        const a = document.createElement('a');

        a.href = URL.createObjectURL(
            new Blob([csv], { type: 'text/csv;charset=utf-8' })
        );

        a.download = `micomate-${kind}-${today}.csv`;
        a.click();

        URL.revokeObjectURL(a.href);
    }


    async function validateExternalAdmin(id, client) {
        if (id === 'tw') {
            const { data: allowed, error } =
                await client.rpc('is_tecwise_admin');

            if (error) throw error;

            if (allowed !== true) {
                throw new Error(
                    'This Tecwise account is not authorised as an administrator.'
                );
            }
        }

        return true;
    }

    async function connectExternal() {
        for (const id of ['bc', 'tw']) {
            try {
                const url = id === 'bc'
                    ? cfg.BOOKS_CORNER_URL
                    : cfg.TECWISE_URL;

                const key = id === 'bc'
                    ? cfg.BOOKS_CORNER_KEY
                    : cfg.TECWISE_KEY;

                if (!url || !key) continue;

                const host = new URL(url).hostname.replace(/[^a-z0-9-]/gi, '-');

                const c = window.supabase.createClient(url, key, {
                    auth: {
                        persistSession: true,
                        autoRefreshToken: true,
                        detectSessionInUrl: true,
                        storageKey: `micomate-${id}-auth-${host}`
                    }
                });

                if (id === 'bc') bc = c;
                else tw = c;

                const { data: sessionData, error } =
                    await c.auth.getSession();

                if (error) throw error;

                if (sessionData?.session) {
                    try {
                        await validateExternalAdmin(id, c);
                        externalSessions[id] = true;
                        await loadSource(id);
                    } catch (e) {
                        await c.auth.signOut();
                        externalSessions[id] = false;
                    }
                }
            } catch (e) {
                console.warn(`${id} connector:`, e);
            }
        }
    }

    async function externalLogin(id) {
        const c = id === 'bc' ? bc : tw;

        if (!c) {
            return toast('Connector is not configured.');
        }

        const business = id === 'bc'
            ? 'Books Corner'
            : 'Tecwise';

        $('#modalEyebrow').textContent =
            `${business.toUpperCase()} ADMIN ACCESS`;

        $('#modalTitle').textContent =
            `Sign in to ${business}`;

        $('#modalBody').innerHTML = `
        <form id="externalLoginForm">
            <div class="notice">
                Use your existing ${business} admin account.
                Your session will be saved in this browser.
            </div>

            <div class="field">
                <label>ADMIN EMAIL</label>
                <input id="externalLoginEmail"
                    type="email"
                    autocomplete="username"
                    required>
            </div>

            <div class="field">
                <label>PASSWORD</label>
                <input id="externalLoginPassword"
                    type="password"
                    autocomplete="current-password"
                    required>
            </div>

            <p id="externalLoginError"
                style="color:#c0392b;min-height:18px"></p>

            <div class="modal-actions">
                <button type="button"
                    class="btn btn-light"
                    onclick="closeModal()">Cancel</button>

                <button id="externalLoginSubmit"
                    type="submit"
                    class="btn btn-primary">
                    Sign in securely
                </button>
            </div>
        </form>
    `;

        $('#modalBackdrop').classList.add('open');

        $('#externalLoginForm').addEventListener('submit', async e => {
            e.preventDefault();

            const button = $('#externalLoginSubmit');
            const errorBox = $('#externalLoginError');

            button.disabled = true;
            button.textContent = 'Signing in…';
            errorBox.textContent = '';

            try {
                const email = $('#externalLoginEmail').value.trim();
                const password = $('#externalLoginPassword').value;

                const { error } = await c.auth.signInWithPassword({
                    email,
                    password
                });

                if (error) throw error;

                await validateExternalAdmin(id, c);

                externalSessions[id] = true;

                await loadSource(id);

                closeModal();
                render();

                toast(`${business} admin connected.`);
            } catch (err) {
                try {
                    await c.auth.signOut();
                } catch (_) { }

                externalSessions[id] = false;
                errorBox.textContent = err.message;
            } finally {
                button.disabled = false;
                button.textContent = 'Sign in securely';
            }
        });
    }


    async function externalLogout(id) {
        const c = id === 'bc' ? bc : tw;

        if (c) await c.auth.signOut();

        externalSessions[id] = false;
        data.sourceProducts[id] = [];

        render();
        toast('External account signed out.');
    }

    async function loadExternal(id) {
        if (!externalSessions[id]) return;

        await loadSource(id);
        render();
    }

    // ==========================================================
    // WEBSITE PRODUCT MANAGEMENT
    // ==========================================================

    let externalFormTarget = 'bc';
    let externalEditId = null;

    function getExternalClient(id) {
        return id === 'bc' ? bc : tw;
    }

    function getExternalCategories(id) {
        const defaults = id === 'bc'
            ? [
                'Akuru Kiyaweeme Kattala',
                'Essentials',
                'Book Packages',
                'Stationery',
                'Toys & Puzzles',
                'Kids & School Essentials'
            ]
            : [
                'Earbuds',
                'Headphones',
                'Power Banks',
                'Accessories'
            ];

        const existing = data.sourceProducts[id]
            .map(p => p.category)
            .filter(Boolean);

        return [...new Set([...defaults, ...existing])]
            .sort((a, b) => a.localeCompare(b));
    }

    function externalCategoryOptions(id, selected = '') {
        const categories = getExternalCategories(id);

        return `
            <option value="">Select category</option>
            ${categories.map(c => `
                <option value="${esc(c)}" ${c === selected ? 'selected' : ''}>
                    ${esc(c)}
                </option>
            `).join('')}
            <option value="__new__">＋ Add new category</option>
        `;
    }

    function openExternalProductForm(id, old = null) {
        if (!externalSessions[id]) {
            return toast('Please sign in to this website first.');
        }

        externalFormTarget = id;
        externalEditId = old ? old.id : null;

        const title = old ? 'Edit product' : 'Add new product';

        const image = old
            ? (id === 'bc' ? old.image : old.image_url)
            : '';

        const categoryOptions = externalCategoryOptions(
            id,
            old?.category || ''
        );

        const isBC = id === 'bc';

        $('#modalEyebrow').textContent =
            isBC ? 'BOOKS CORNER CATALOGUE' : 'TECWISE CATALOGUE';

        $('#modalTitle').textContent = title;

        $('#modalBody').innerHTML = `
            <div class="form-grid">

                <div class="field full">
                    <label>UPLOAD TO WEBSITE</label>
                    <select id="xpTarget" onchange="changeExternalTarget(this.value)">
                        <option value="bc" ${id === 'bc' ? 'selected' : ''}>BooksCorner.lk</option>
                        <option value="tw" ${id === 'tw' ? 'selected' : ''}>Tecwise.lk</option>
                    </select>
                </div>

                <div class="field">
                    <label>PRODUCT NAME ${isBC ? '(ENGLISH)' : ''}</label>
                    <input id="xpName" value="${esc(old?.name_en || old?.name || '')}" required>
                </div>

                ${isBC ? `
                    <div class="field">
                        <label>PRODUCT NAME (SINHALA)</label>
                        <input id="xpNameSi" value="${esc(old?.name_si || '')}">
                    </div>
                ` : ''}

                <div class="field">
                    <label>CATEGORY</label>
                    <select id="xpCategory" onchange="handleExternalCategory(this.value)">
                        ${categoryOptions}
                    </select>
                </div>

                <div class="field">
                    <label>PRICE (LKR)</label>
                    <input id="xpPrice" type="number" min="0" step="0.01" value="${old?.price ?? ''}" required>
                </div>

                <div class="field">
                    <label>OLD PRICE (LKR)</label>
                    <input id="xpOldPrice" type="number" min="0" step="0.01" value="${old?.old_price ?? ''}">
                </div>

                ${!isBC ? `
                    <div class="field">
                        <label>STOCK QUANTITY</label>
                        <input id="xpStock" type="number" min="0" value="${old?.stock ?? 0}">
                    </div>
                ` : ''}

                <div class="field full">
                    <label>PRODUCT IMAGE URL</label>
                    <input id="xpImageUrl" type="url" placeholder="https://example.com/image.jpg" value="${esc(image)}" oninput="previewExternalImage(this.value)">
                </div>

                ${isBC ? `
                    <div class="field full">
                        <label>OR UPLOAD IMAGE FILE</label>
                        <input id="xpImageFile" type="file" accept="image/*" onchange="previewExternalFile(this)">
                    </div>
                ` : ''}

                <div class="field full">
                    <label>IMAGE PREVIEW</label>
                    <div style="width:100%;height:190px;background:#f4f4f4;border-radius:12px;display:flex;align-items:center;justify-content:center;overflow:hidden">
                        <img id="xpImagePreview" src="${esc(image)}" alt="Product preview" style="max-width:100%;max-height:100%;object-fit:contain;${image ? '' : 'display:none'}">
                        <span id="xpImagePlaceholder" style="${image ? 'display:none' : ''}">No image selected</span>
                    </div>
                </div>

                <div class="field full">
                    <label>DESCRIPTION</label>
                    <textarea id="xpDescription" rows="3">${esc(old?.description || '')}</textarea>
                </div>

                ${isBC ? `
                    <div class="field full">
                        <label>PRODUCT URL SLUG</label>
                        <input id="xpSlug" value="${esc(old?.slug || '')}" placeholder="product-name">
                    </div>
                ` : `
                    <div class="field">
                        <label>FEATURED PRODUCT</label>
                        <select id="xpFeatured">
                            <option value="false" ${old?.featured ? '' : 'selected'}>No</option>
                            <option value="true" ${old?.featured ? 'selected' : ''}>Yes</option>
                        </select>
                    </div>

                    <div class="field">
                        <label>PRODUCT STATUS</label>
                        <select id="xpActive">
                            <option value="true" ${old?.is_active === false ? '' : 'selected'}>Active</option>
                            <option value="false" ${old?.is_active === false ? 'selected' : ''}>Hidden</option>
                        </select>
                    </div>
                `}
            </div>

            <div class="modal-actions">
                <button class="btn btn-light" onclick="closeModal()">Cancel</button>
                <button class="btn btn-primary" onclick="saveExternalProduct()">
                    ${old ? 'Update product' : 'Save product'}
                </button>
            </div>
        `;

        $('#modalBackdrop').classList.add('open');
    }

    function changeExternalTarget(id) {
        if (!externalSessions[id]) {
            toast('Please sign in to ' + (id === 'bc' ? 'Books Corner' : 'Tecwise') + ' first.');
            $('#xpTarget').value = externalFormTarget;
            return;
        }

        const old = externalEditId
            ? data.sourceProducts[externalFormTarget].find(
                p => String(p.id) === String(externalEditId)
            )
            : null;

        if (externalEditId && id !== externalFormTarget) {
            toast('To edit an existing product, keep its original website selected.');
            $('#xpTarget').value = externalFormTarget;
            return;
        }

        openExternalProductForm(id, old);
    }

    function handleExternalCategory(value) {
        if (value !== '__new__') return;

        const name = prompt('Enter the new category name:');

        if (!name || !name.trim()) {
            $('#xpCategory').value = '';
            return;
        }

        const clean = name.trim();

        const exists = [...$('#xpCategory').options]
            .some(o => o.value.toLowerCase() === clean.toLowerCase());

        if (!exists) {
            const option = document.createElement('option');
            option.value = clean;
            option.textContent = clean;

            $('#xpCategory').insertBefore(
                option,
                $('#xpCategory').lastElementChild
            );
        }

        $('#xpCategory').value = clean;
    }

    function previewExternalImage(url) {
        const img = $('#xpImagePreview');
        const placeholder = $('#xpImagePlaceholder');

        if (!img || !placeholder) return;

        if (!url) {
            img.style.display = 'none';
            img.removeAttribute('src');
            placeholder.style.display = '';
            return;
        }

        img.onload = () => {
            img.style.display = '';
            placeholder.style.display = 'none';
        };

        img.onerror = () => {
            img.style.display = 'none';
            placeholder.style.display = '';
            placeholder.textContent = 'Image could not be loaded';
        };

        img.src = url;
    }

    function previewExternalFile(input) {
        const file = input.files?.[0];

        if (!file) return;

        if (!file.type.startsWith('image/')) {
            toast('Please select an image file.');
            input.value = '';
            return;
        }

        const url = URL.createObjectURL(file);

        previewExternalImage(url);
    }

    async function uploadBooksCornerImage(file) {
        if (!file) return null;

        const extension =
            file.name.split('.').pop().toLowerCase() || 'jpg';

        const fileName =
            `${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;

        const { data: uploaded, error } = await bc.storage
            .from('product-images')
            .upload(fileName, file, {
                cacheControl: '3600',
                upsert: true
            });

        if (error) throw error;

        const { data: publicData } = bc.storage
            .from('product-images')
            .getPublicUrl(uploaded.path);

        return publicData.publicUrl;
    }

    async function saveExternalProduct() {
        const id = $('#xpTarget').value;
        const c = getExternalClient(id);

        if (!externalSessions[id] || !c) {
            return toast('Please sign in to the selected website first.');
        }

        try {
            const name = $('#xpName').value.trim();
            const category = $('#xpCategory').value.trim();
            const price = Number($('#xpPrice').value);
            const oldPriceText = $('#xpOldPrice').value.trim();
            const old_price = oldPriceText === ''
                ? null
                : Number(oldPriceText);

            if (!name) throw new Error('Product name is required.');
            if (!category || category === '__new__') {
                throw new Error('Please select a category.');
            }
            if (!Number.isFinite(price) || price < 0) {
                throw new Error('Please enter a valid price.');
            }
            if (old_price !== null && (!Number.isFinite(old_price) || old_price < 0)) {
                throw new Error('Please enter a valid old price.');
            }

            let image = $('#xpImageUrl').value.trim();

            if (id === 'bc') {
                const file = $('#xpImageFile')?.files?.[0];

                if (file) {
                    image = await uploadBooksCornerImage(file);
                }
            }

            if (!image) {
                throw new Error('Please provide a product image URL or upload an image.');
            }

            let payload;

            if (id === 'bc') {
                const name_en = name;
                const name_si = $('#xpNameSi').value.trim();

                let slug = $('#xpSlug').value.trim();

                if (!slug) {
                    slug = name_en.toLowerCase()
                        .trim()
                        .replace(/[^a-z0-9]+/g, '-')
                        .replace(/^-|-$/g, '');
                }

                payload = {
                    name_en,
                    name_si,
                    category,
                    price,
                    old_price,
                    image,
                    slug,
                    description: $('#xpDescription').value.trim() || null
                };

            } else {
                const stock = Number($('#xpStock').value);

                if (!Number.isInteger(stock) || stock < 0) {
                    throw new Error('Please enter a valid stock quantity.');
                }

                payload = {
                    name,
                    category,
                    price,
                    old_price: old_price ?? 0,
                    stock,
                    image_url: image,
                    description: $('#xpDescription').value.trim(),
                    featured: $('#xpFeatured').value === 'true',
                    is_active: $('#xpActive').value === 'true'
                };
            }

            let result;

            if (externalEditId) {
                result = await c
                    .from('products')
                    .update(payload)
                    .eq('id', externalEditId);
            } else {
                result = await c
                    .from('products')
                    .insert(payload);
            }

            if (result.error) throw result.error;

            closeModal();

            await loadExternal(id);

            toast(
                externalEditId
                    ? 'Product updated successfully.'
                    : 'Product added successfully.'
            );

        } catch (e) {
            toast('Product save failed: ' + e.message);
        }
    }

    async function externalAdd(id) {
        openExternalProductForm(id);
    }

    async function externalEdit(id, productId) {
        if (!externalSessions[id]) {
            return toast('Sign in first.');
        }

        const old = data.sourceProducts[id].find(
            p => String(p.id) === String(productId)
        );

        if (!old) return;

        openExternalProductForm(id, old);
    }

    async function externalDelete(id, productId) {
        const c = getExternalClient(id);

        if (!externalSessions[id]) {
            return toast('Sign in first.');
        }

        const old = data.sourceProducts[id].find(
            p => String(p.id) === String(productId)
        );

        if (!old || !confirm(
            'Permanently delete ' +
            old.name +
            ' from ' +
            (id === 'bc' ? 'Books Corner' : 'Tecwise') +
            '?'
        )) return;

        try {
            const { error } = await c
                .from('products')
                .delete()
                .eq('id', old.id);

            if (error) throw error;

            await loadExternal(id);

            toast('Product deleted.');

        } catch (e) {
            toast('Delete failed: ' + e.message);
        }
    }

    function quickRestockAction(){if(!bcStockItems.length)return toast('No Books Corner stock items.');$('#modalEyebrow').textContent='QUICK ACTION';$('#modalTitle').textContent='Quick restock';$('#modalBody').innerHTML=`<div class="field"><label>STOCK ITEM</label><select id="hotRestockItem">${bcStockItems.map(p=>`<option value="${p.id}">${esc(p.name)} · ${p.quantity} in stock</option>`).join('')}</select></div><div class="field"><label>QUANTITY</label><input id="hotRestockQty" type="number" min="1" value="1"></div><div class="field"><label>UNIT COST (LKR)</label><input id="hotRestockCost" type="number" min="0" step="0.01" value="0"></div><div class="field"><label>SUPPLIER / NOTE</label><input id="hotRestockNote"></div><div class="modal-actions"><button class="btn btn-light" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveHotRestock()">Restock</button></div>`;$('#modalBackdrop').classList.add('open');}
    async function saveHotRestock(){try{const item=bcStockItems.find(p=>p.id===$('#hotRestockItem').value),qty=Number($('#hotRestockQty').value),cost=Number($('#hotRestockCost').value);if(!item||!Number.isInteger(qty)||qty<1||!Number.isFinite(cost)||cost<0)throw new Error('Check item, quantity and cost.');const before=Number(item.quantity),after=before+qty;const {error:u}=await central.from('bc_stock_items').update({quantity:after,cost_price:cost||item.cost_price}).eq('id',item.id);if(u)throw u;const {error:m}=await central.from('bc_stock_movements').insert({item_id:item.id,movement_type:'restock',quantity_change:qty,quantity_before:before,quantity_after:after,unit_cost:cost,note:$('#hotRestockNote').value.trim()||'Quick restock',created_by:user.id});if(m)throw m;const total=qty*cost;if(total>0){const {error:e}=await central.from('mimo_expenses').insert({expense_date:today,category:'Stock Purchase',description:`${item.name} × ${qty} · ${$('#hotRestockNote').value.trim()||'Quick restock'}`,amount:total,website_code:'BC',actor:user.id});if(e)throw e;}closeModal();await refreshAll();toast('Restock saved and expense recorded.');}catch(e){toast('Restock failed: '+e.message);}}
    function quickReturnAction(){openForm('return');} function quickManualOrderAction(){openManualOrderForm();} function quickWorkerOrderAction(){const code=prompt('Worker code (e.g. EB35):');if(code!==null)openManualOrderForm(code.trim().toUpperCase());} function quickExpenseAction(){openForm('expense');}

    // ==========================================================
    // APP INITIALIZATION
    // ==========================================================

    function wire() {
        document.querySelectorAll('.nav-item').forEach(b => {
            b.addEventListener('click', () => nav(b.dataset.page));
        });

        $('#mobileMenu').onclick = () =>
            $('#sidebar').classList.toggle('open');

        $('#modalClose').onclick = closeModal;

        $('#modalBackdrop').addEventListener('click', e => {
            if (e.target.id === 'modalBackdrop') closeModal();
        });

        $('#quickAddBtn').onclick = () => {
            if (current === 'inventory') {
                if (inventoryBusiness === 'bc') {
                    openBCStockForm();
                } else {
                    externalAdd('tw');
                }
                return;
            }

            openForm(({
                employees: 'employee',
                attendance: 'attendance',
                finance: 'expense',
                recipes: 'recipe',
                returns: 'return'
            })[current] || 'expense');
        };

        $('#exportBtn').onclick = () =>
            exportData(
                current === 'inventory' ? 'products' :
                    current === 'employees' ? 'employees' :
                        current === 'attendance' ? 'attendance' :
                            current === 'finance' ? 'expenses' :
                                'orders'
            );

        $('#quickRestockBtn')?.addEventListener('click',quickRestockAction);$('#quickReturnBtn')?.addEventListener('click',quickReturnAction);$('#quickOrderBtn')?.addEventListener('click',quickManualOrderAction);$('#quickWorkerOrderBtn')?.addEventListener('click',quickWorkerOrderAction);$('#quickExpenseBtn')?.addEventListener('click',quickExpenseAction);

        $('#notifyBtn').onclick = () =>
            toast(`${data.orders.filter(o => !o.recipe_id).length} orders need package assignment.`);

        $('#loginForm').addEventListener('submit', signIn);
        $('#signOutBtn').onclick = signOut;

        document.addEventListener('change', e => {
            if (e.target && e.target.id === 'excelFile') {
                if (e.target.files[0]) importExcel(e.target.files[0]);
                e.target.value = '';
            }
        });
    }

    async function start() {
        wire();

        try {
            if (!cfg.CENTRAL_URL || !cfg.CENTRAL_KEY) {
                throw new Error('Central Supabase configuration is missing.');
            }

            central = window.supabase.createClient(
                cfg.CENTRAL_URL,
                cfg.CENTRAL_KEY
            );

            await connectExternal();
            await authSession();

            central.auth.onAuthStateChange((event, session) => {
                if (event === 'SIGNED_OUT') {
                    user = null;
                    profile = null;
                    showLogin();
                }
            });

        } catch (e) {
            showLogin(e.message);
        }
    }

    window.externalLogin = externalLogin;
    window.externalLogout = externalLogout;
    window.loadExternal = loadExternal;
    window.externalAdd = externalAdd;
    window.externalEdit = externalEdit;
    window.externalDelete = externalDelete;

    window.openExternalProductForm = openExternalProductForm;
    window.changeExternalTarget = changeExternalTarget;
    window.handleExternalCategory = handleExternalCategory;
    window.previewExternalImage = previewExternalImage;
    window.previewExternalFile = previewExternalFile;
    window.saveExternalProduct = saveExternalProduct;

    window.setPayrollMonth = setPayrollMonth; window.refreshPayroll = refreshPayroll; window.generatePayroll = generatePayroll; window.editWorkerRates = editWorkerRates; window.saveWorkerRates = saveWorkerRates; window.payWorker = payWorker; window.submitPayrollPayment=submitPayrollPayment; window.printPaysheet=printPaysheet; window.openPayrollReceipt=openPayrollReceipt; window.workerSaveWaybill=workerSaveWaybill; window.adjustPayroll=adjustPayroll; window.savePayrollAdjustment=savePayrollAdjustment; window.openOvertimeForm=openOvertimeForm; window.toggleOvertimeMethod=toggleOvertimeMethod; window.saveOvertime=saveOvertime; window.approveOvertime=approveOvertime; window.editDeliverySettings=editDeliverySettings; window.saveDeliverySettings=saveDeliverySettings;
    window.openForm = openForm;
    window.closeModal = closeModal;
    window.saveForm = saveForm;
    window.addRecipeLine = addRecipeLine;
    window.assignOrder = assignOrder;
    window.editRecipe = editRecipe;
    window.saveOrderAssignment = saveOrderAssignment;
    window.addAssignmentManualLine = addAssignmentManualLine;
    window.deleteOrder = deleteOrder;
    window.toggleOrderSelection = toggleOrderSelection;
    window.toggleAllOrders = toggleAllOrders;
    window.bulkDeleteOrders = bulkDeleteOrders;
    window.autoMatchAllOrders = autoMatchAllOrders;
    window.openManualOrderForm = openManualOrderForm;
    window.saveManualOrder = saveManualOrder;
    window.previewRecipeImage = previewRecipeImage;
    window.createWorkerAccount = createWorkerAccount;
    window.submitWorkerAccount = submitWorkerAccount;
    window.saveHotRestock = saveHotRestock;
    window.adjustStock = adjustStock;
    window.verifyWaybill = verifyWaybill;
    window.exportData = exportData;
    window.openStockPurchase = openStockPurchase;
    window.filterPurchaseItems = filterPurchaseItems;
    window.updatePurchaseTotal = updatePurchaseTotal;
    window.saveStockPurchase = saveStockPurchase;
    window.updateBCImportCount = updateBCImportCount;
    window.selectAllBCProducts = selectAllBCProducts;
    window.importSelectedBCProducts = importSelectedBCProducts;
    window.toggleBCProduct = toggleBCProduct;
    window.clearBCProductSelection = clearBCProductSelection;
  
window.selectInventoryView = selectInventoryView;
window.selectInventoryBusiness = selectInventoryBusiness;
window.searchInventory = searchInventory;
window.updateWebsiteStock = updateWebsiteStock;

window.openQuickRestock = openQuickRestock;
window.filterRestockProducts = filterRestockProducts;
window.saveQuickRestock = saveQuickRestock;
window.removeFromStock = removeFromStock;

window.searchStockProduct = searchStockProduct;
window.chooseStockProduct = chooseStockProduct;
window.restockSelectedProduct = restockSelectedProduct;
window.markSelectedOutOfStock = markSelectedOutOfStock;

// MICOMATE STOCK MANAGEMENT
window.openStockItemForm = openStockItemForm;
window.saveStockItem = saveStockItem;

window.restockStockItem = restockStockItem;
window.setStockOut = setStockOut;
window.deleteStockItem = deleteStockItem;

window.refreshStock = refreshStock;
window.selectInventoryBusiness = selectInventoryBusiness;
window.selectInventoryView = selectInventoryView;
window.searchInventory = searchInventory;

// Books Corner MICOMATE stock
window.openBCStockForm = openBCStockForm;
window.saveBCStockItem = saveBCStockItem;
window.restockBCItem = restockBCItem;
window.outOfStockBCItem = outOfStockBCItem;
window.deleteBCStockItem = deleteBCStockItem;
window.refreshStock = refreshStock;

// Tecwise website stock
window.updateWebsiteStock = updateWebsiteStock;
window.refreshTecwiseStock = refreshTecwiseStock;

// Inventory controls
window.selectInventoryBusiness = selectInventoryBusiness;
window.selectInventoryView = selectInventoryView;
window.searchInventory = searchInventory;

window.previewBCStockImage = previewBCStockImage;
window.dropBCStockImage = dropBCStockImage;
window.uploadBCStockImageOnClick = uploadBCStockImageOnClick;

    document.querySelectorAll('.nav-item').forEach(btn => { btn.title = btn.textContent.trim().replace(/\\s+/g,' '); });
    start();
})();