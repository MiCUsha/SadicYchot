const SERVICES=[
    {id:'food',name:'Питание',emoji:'🍲',price:171.65,unit:'день'},
    {id:'cocktail',name:'Кислородный коктейль',emoji:'🥤',price:60,unit:'раз'},
    {id:'salt',name:'Солевая шахта',emoji:'🧂',price:150,unit:'раз'},
    {id:'club',name:'Кружок',emoji:'🎨',price:180,unit:'занятие'}
];

const KEY='moySadikDataV1';
let db=load();
let state=getActiveChild();
let tab='home';
let shown=new Date();
let selectedDate=dateKey(new Date());

function freshChild(id='child-1',name='Ребёнок 1'){
    return {
        id,
        name,
        tariffs:Object.fromEntries(SERVICES.map(s=>[s.id,s.price])),
        months:{}
    };
}

function normalizeChild(child,index=0){
    const defaults=freshChild(
        child?.id||`child-${index+1}`,
        child?.name||`Ребёнок ${index+1}`
    );

    return {
        ...defaults,
        ...child,
        id:child?.id||defaults.id,
        name:child?.name||defaults.name,
        tariffs:{
            ...defaults.tariffs,
            ...(child?.tariffs||{})
        },
        months:child?.months&&typeof child.months==='object'
            ?child.months
            :{}
    };
}

function fresh(){
    return {
        version:3,
        activeChildId:'child-1',
        children:[freshChild()]
    };
}

function load(){
    try{
        const raw=JSON.parse(localStorage.getItem(KEY)||'null');

        if(!raw)return fresh();

        if(Array.isArray(raw.children)&&raw.children.length){
            const children=raw.children.map(normalizeChild);

            const activeChildId=children.some(
                child=>child.id===raw.activeChildId
            )?raw.activeChildId:children[0].id;

            return {
                ...raw,
                version:3,
                activeChildId,
                children
            };
        }

        const child=freshChild('child-1','Ребёнок 1');
        child.tariffs={...child.tariffs,...(raw.tariffs||{})};
        child.months=raw.months||{};

        return {
            version:3,
            activeChildId:child.id,
            children:[child]
        };
    }catch(error){
        console.error('Не удалось загрузить данные «Мой садик»:',error);
        return fresh();
    }
}

function getActiveChild(){
    return db.children.find(
        child=>child.id===db.activeChildId
    )||db.children[0];
}

function save(){
    db.children.forEach((child,index)=>{
        Object.assign(child,normalizeChild(child,index));
    });

    db.activeChildId=state.id;
    localStorage.setItem(KEY,JSON.stringify(db));
}

function getTariff(serviceId){
    const service=SERVICES.find(item=>item.id===serviceId);
    const value=Number(state?.tariffs?.[serviceId]);

    return Number.isFinite(value)&&value>=0
        ?value
        :(service?.price??0);
}

function dateKey(d){
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function monthKey(d){
    return dateKey(new Date(d.getFullYear(),d.getMonth(),1)).slice(0,7);
}

function monthData(key=monthKey(shown)){
    if(!state.months[key]){
        state.months[key]={
            mode:'calendar',
            days:{},
            manual:{food:0,cocktail:0,salt:0,club:0},
            monthlyCounts:{},
            notes:''
        };
    }

    const m=state.months[key];
    m.monthlyCounts??={};
    m.manual??={food:0,cocktail:0,salt:0,club:0};
    m.days??={};

    return m;
}

function esc(s){
    return String(s??'').replace(/[&<>"']/g,c=>({
        '&':'&amp;',
        '<':'&lt;',
        '>':'&gt;',
        '"':'&quot;',
        "'":'&#39;'
    }[c]));
}

function money(n){
    return Number(n||0).toLocaleString('ru-RU',{
        minimumFractionDigits:2,
        maximumFractionDigits:2
    })+' ₽';
}

function fmtMonth(d){
    return d.toLocaleDateString('ru-RU',{
        month:'long',
        year:'numeric'
    });
}

function calc(key){
    let m=monthData(key);
    let counts={food:0,cocktail:0,salt:0,club:0};

    if(m.mode==='calendar'){
        Object.values(m.days).forEach(day=>{
            SERVICES.forEach(s=>{
                if(day[s.id])counts[s.id]++;
            });
        });

        SERVICES.forEach(s=>{
            if(Object.prototype.hasOwnProperty.call(m.monthlyCounts,s.id)){
                counts[s.id]=Math.max(
                    0,
                    Number(m.monthlyCounts[s.id])||0
                );
            }
        });
    }else{
        counts={...counts,...m.manual};
    }

    let sums={};

    SERVICES.forEach(s=>{
        sums[s.id]=counts[s.id]*getTariff(s.id);
    });

    return {
        counts,
        sums,
        total:Object.values(sums).reduce((a,b)=>a+b,0)
    };
}

function go(t){
    tab=t;

    document.querySelectorAll('.tab').forEach(b=>{
        b.classList.toggle('active',b.dataset.tab===t);
    });

    render();
}

function changeMonth(n){
    shown=new Date(shown.getFullYear(),shown.getMonth()+n,1);

    selectedDate=dateKey(new Date(
        shown.getFullYear(),
        shown.getMonth(),
        Math.min(
            new Date().getDate(),
            new Date(
                shown.getFullYear(),
                shown.getMonth()+1,
                0
            ).getDate()
        )
    ));

    render();
}

function monthHeader(){
    return `<div class="month-switch">
        <button class="round-btn" onclick="changeMonth(-1)">‹</button>
        <div class="month-center">
            <div class="month-label">${fmtMonth(shown)}</div>
            <button class="round-btn" onclick="document.getElementById('monthPicker').click()">⌄</button>
            <input id="monthPicker" class="month-input" type="month"
                value="${monthKey(shown)}"
                onchange="pickMonth(this.value)">
        </div>
        <button class="round-btn" onclick="changeMonth(1)">›</button>
    </div>`;
}

function pickMonth(v){
    if(!v)return;

    let [y,m]=v.split('-').map(Number);
    shown=new Date(y,m-1,1);

    render();
}

function render(){
    const root=document.getElementById('view');
    let page='';

    if(tab==='home')page=home();
    if(tab==='calendar')page=calendar();
    if(tab==='reports')page=reports();
    if(tab==='settings')page=settings();

    root.innerHTML=childSwitcher()+page;
}

function childSwitcher(){
    return `<div class="child-switcher">
        <span>👧 Ребёнок</span>
        <select class="child-select" aria-label="Выбрать ребёнка"
            onchange="selectChild(this.value)">
            ${db.children.map(c=>`
                <option value="${esc(c.id)}" ${c.id===state.id?'selected':''}>
                    ${esc(c.name)}
                </option>
            `).join('')}
        </select>
    </div>`;
}

function selectChild(id){
    const child=db.children.find(c=>c.id===id);
    if(!child)return;

    state=child;
    db.activeChildId=id;

    save();
    render();

    toast('Открыт учёт: '+child.name);
}

function addChild(){
    const name=prompt('Как зовут ребёнка?');
    if(name===null)return;

    const clean=name.trim();

    if(!clean){
        toast('Введи имя ребёнка');
        return;
    }

    const id='child-'+Date.now()+'-'+Math.floor(Math.random()*10000);
    const child=freshChild(id,clean);

    db.children.push(child);
    state=child;
    db.activeChildId=id;

    save();
    render();

    toast('Ребёнок добавлен');
}

function renameChild(id){
    const child=db.children.find(c=>c.id===id);
    if(!child)return;

    const name=prompt('Новое имя ребёнка:',child.name);
    if(name===null)return;

    const clean=name.trim();

    if(!clean){
        toast('Имя не может быть пустым');
        return;
    }

    child.name=clean;

    save();
    render();

    toast('Имя изменено');
}

function deleteChild(id){
    if(db.children.length<=1){
        toast('Нельзя удалить последнего ребёнка');
        return;
    }

    const child=db.children.find(c=>c.id===id);
    if(!child)return;

    if(!confirm(
        `Удалить профиль «${child.name}» вместе со всеми его отметками и отчётами? Это действие нельзя отменить.`
    ))return;

    db.children=db.children.filter(c=>c.id!==id);

    if(state.id===id){
        state=db.children[0];
    }

    db.activeChildId=state.id;

    save();
    render();

    toast('Профиль удалён');
}

function home(){
    let k=monthKey(shown);
    let m=monthData(k);
    let c=calc(k);
    let days=c.counts.food;

    return `<div class="greeting">ТВОЙ МАЛЕНЬКИЙ ПОМОЩНИК 🌱</div>
    <div class="hero-title">Всё по полочкам,<br>а заботы — с любовью</div>
    ${monthHeader()}

    <section class="card total-card">
        <div class="eyebrow">РАСХОДЫ ЗА МЕСЯЦ</div>
        <div class="total-amount">${money(c.total)}</div>
        <div class="total-foot">
            ${m.mode==='calendar'?'Учёт по календарю':'Учёт вручную'}
            · ${days} ${plural(days,'день','дня','дней')} питания
        </div>
    </section>

    <div class="stats-grid">
        <div class="stat-card">
            <div class="stat-icon">🍲</div>
            <div class="stat-value">${money(c.sums.food)}</div>
            <div class="stat-label">Питание · ${c.counts.food} дн.</div>
        </div>
        <div class="stat-card pink">
            <div class="stat-icon">🥤</div>
            <div class="stat-value">${money(c.sums.cocktail)}</div>
            <div class="stat-label">Коктейли · ${c.counts.cocktail} шт.</div>
        </div>
        <div class="stat-card lav">
            <div class="stat-icon">🧂</div>
            <div class="stat-value">${money(c.sums.salt)}</div>
            <div class="stat-label">Солевая шахта · ${c.counts.salt}</div>
        </div>
        <div class="stat-card peach">
            <div class="stat-icon">🎨</div>
            <div class="stat-value">${money(c.sums.club)}</div>
            <div class="stat-label">Кружок · ${c.counts.club}</div>
        </div>
    </div>

    <div class="section-head"><h2>Быстрый доступ</h2></div>
    <div class="quick-grid">
        <button class="quick" onclick="go('calendar')"><span>🗓️</span>Отметить день</button>
        <button class="quick" onclick="go('reports')"><span>🧾</span>Мой отчёт</button>
        <button class="quick" onclick="go('settings')"><span>⚙️</span>Тарифы</button>
    </div>

    <div class="section-head"><h2>Маленькая подсказка</h2></div>
    <div class="hint">
        🌸 Отмечай посещения в календаре — стоимость питания и дополнительных занятий посчитается автоматически. Данные сохраняются на этом устройстве.
    </div>`;
}

function calendar(){
    let k=monthKey(shown);
    let m=monthData(k);
    let first=new Date(shown.getFullYear(),shown.getMonth(),1);
    let offset=(first.getDay()+6)%7;
    let total=new Date(shown.getFullYear(),shown.getMonth()+1,0).getDate();
    let cells='';

    for(let i=0;i<offset;i++){
        cells+=`<button class="day muted" disabled></button>`;
    }

    for(let d=1;d<=total;d++){
        let key=dateKey(new Date(shown.getFullYear(),shown.getMonth(),d));
        let day=m.days[key]||{};
        let count=SERVICES.filter(s=>day[s.id]).length;
        let isToday=key===dateKey(new Date());

        cells+=`<button class="day ${count?'has-data':''} ${isToday?'today':''} ${key===selectedDate?'selected':''}"
            onclick="selectDay('${key}')">
            ${d}
            ${count?`<span class="dots">${'<i></i>'.repeat(count)}</span>`:''}
        </button>`;
    }

    return `<div class="greeting">ТВОЙ КАЛЕНДАРЬ 🌷</div>
    <div class="hero-title">Посещения и занятия</div>
    ${monthHeader()}

    <div class="card calendar-card">
        <div class="weekdays">
            ${['ПН','ВТ','СР','ЧТ','ПТ','СБ','ВС'].map(x=>`<div>${x}</div>`).join('')}
        </div>
        <div class="days">${cells}</div>
        <div class="legend">
            <span>🟢 есть отметки</span>
            <span>🌸 выбранный день</span>
        </div>
    </div>

    <div class="section-head">
        <h2>${new Date(selectedDate+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long'})}</h2>
        <button class="text-btn" onclick="clearDay()">Сбросить день</button>
    </div>

    ${m.mode==='calendar'?dayEditor(m)+monthlyEditor(m):manualEditor(m)}

    <div class="section-head"><h2>Способ учёта</h2></div>
    <div class="card">
        <div class="muted">
            ${m.mode==='calendar'
                ?'Сейчас используется календарь посещений.'
                :'Сейчас используется ручной ввод количества.'}
        </div>
        <button class="secondary" style="margin-top:10px" onclick="switchMode()">
            Переключить на ${m.mode==='calendar'?'ручной ввод':'календарь'}
        </button>
    </div>`;
}

function manualEditor(m){
    return `<div class="card">
        <div class="service-list">
            ${SERVICES.map(s=>`
                <label>
                    <span class="field-label">
                        ${s.emoji} ${s.name} · ${money(getTariff(s.id))} за ${s.unit}
                    </span>
                    <input class="field" type="number" min="0" step="1"
                        value="${Number(m.manual[s.id]||0)}"
                        onchange="setManual('${s.id}',this.value)"
                        placeholder="Количество">
                </label>
            `).join('')}
        </div>
        <div class="muted" style="margin-top:12px">
            Введи количество за весь месяц. Изменения сохраняются автоматически.
        </div>
    </div>`;
}

/* ВАЖНО: прежний вертикальный список услуг с ценами и галочками. */
function dayEditor(m){
    let day=m.days[selectedDate]||{};

    return `
    <div class="card day-services-card">

        <div class="day-services-heading">
            <div class="day-services-title">
                Отметь услуги за этот день
            </div>
            <div class="day-services-subtitle">
                Выбери всё, что посещал ребёнок
            </div>
        </div>

        <div class="day-services-list">

            ${SERVICES.map(s=>{
                const checked=!!day[s.id];

                return `
                <label class="day-service ${checked?'checked':''}">

                    <input
                        class="day-service-checkbox"
                        type="checkbox"
                        ${checked?'checked':''}
                        onchange="toggleService('${s.id}',this.checked)"
                    >

                    <span class="day-service-icon">
                        ${s.emoji}
                    </span>

                    <span class="day-service-info">
                        <span class="day-service-name">
                            ${s.name}
                        </span>

                        <span class="day-service-price">
                            ${money(getTariff(s.id))}
                            <span>за ${s.unit}</span>
                        </span>
                    </span>

                    <span class="day-service-check">
                        ${checked?'✓':''}
                    </span>

                </label>
                `;
            }).join('')}

        </div>

        <div class="day-services-footer">
            Отметки сохраняются автоматически 🌸
        </div>

    </div>`;
}

function monthlyEditor(m){
    return `<div class="section-head">
        <h2>Или указать количество за месяц</h2>
    </div>
    <div class="card">
        <div class="muted" style="margin-bottom:10px">
            Например: за январь было 15 коктейлей. Заполни только те услуги, которые удобнее учитывать общей суммой. Это число заменит дневные отметки только для выбранной услуги — двойного начисления не будет. Оставь поле пустым, чтобы считать по календарю.
        </div>
        <div class="service-list">
            ${SERVICES.map(s=>`
                <label>
                    <span class="field-label">
                        ${s.emoji} ${s.name} · ${money(getTariff(s.id))} за ${s.unit}
                    </span>
                    <input class="field" type="number" min="0" step="1"
                        value="${Object.prototype.hasOwnProperty.call(m.monthlyCounts,s.id)?Number(m.monthlyCounts[s.id]):''}"
                        onchange="setMonthlyCount('${s.id}',this.value)"
                        placeholder="Не задано — считать по дням">
                </label>
            `).join('')}
        </div>
        <div class="muted" style="margin-top:12px">
            Можно одновременно отмечать питание по дням и вводить коктейли, солевую шахту или кружок за весь месяц.
        </div>
    </div>`;
}

function reports(){
    let k=monthKey(shown);
    let m=monthData(k);
    let c=calc(k);

    return `<div class="greeting">ЦИФРЫ БЕЗ СЛОЖНОСТЕЙ 💗</div>
    <div class="hero-title">Отчёт за месяц</div>
    ${monthHeader()}

    <div class="card">
        <div class="eyebrow">ИТОГО ЗА ${fmtMonth(shown).toLocaleUpperCase('ru-RU')}</div>
        <div class="total-amount">${money(c.total)}</div>

        ${SERVICES.map(s=>`
            <div class="report-row">
                <div class="report-left">
                    <span>${s.emoji}</span>
                    <div>
                        ${s.name}
                        <div class="muted">
                            ${c.counts[s.id]} × ${money(getTariff(s.id))}
                        </div>
                    </div>
                </div>
                <div class="report-right">${money(c.sums[s.id])}</div>
            </div>
        `).join('')}

        <div class="grand">
            <span>Итого</span>
            <span>${money(c.total)}</span>
        </div>
    </div>

    <div class="section-head"><h2>Заметки месяца</h2></div>
    <div class="card">
        <textarea id="notes" class="field" rows="4"
            placeholder="Например: болели с 10 по 14 число…"
            oninput="saveNotes(this.value)">${esc(m.notes)}</textarea>
        <div class="muted" style="margin-top:7px">
            Заметки сохраняются отдельно для каждого месяца.
        </div>
    </div>

    <div class="button-row">
        <button class="secondary" onclick="copyReport()">📋 Скопировать</button>
        <button class="primary" onclick="window.print()">🖨️ PDF / печать</button>
    </div>

    <div class="section-head"><h2>История расходов</h2></div>
    <div class="month-list">${historyList()}</div>`;
}

function historyList(){
    let keys=Object.keys(state.months).sort().reverse();

    if(!keys.length){
        return '<div class="empty">Здесь появятся сохранённые месяцы</div>';
    }

    return keys.map(k=>{
        let [y,mo]=k.split('-').map(Number);
        let d=new Date(y,mo-1,1);

        return `<button class="month-item" onclick="openHistory('${k}')">
            <span>🌼 ${fmtMonth(d)}</span>
            <span>${money(calc(k).total)}　›</span>
        </button>`;
    }).join('');
}

function settings(){
    return `<div class="greeting">ВСЁ ПОД ТВОИМ КОНТРОЛЕМ ⚙️</div>
    <div class="hero-title">Настройки</div>

    <div class="section-head">
        <h2>Дети</h2>
        <button class="text-btn" onclick="addChild()">＋ Добавить</button>
    </div>

    <div class="card">
        <div class="muted" style="margin-bottom:8px">
            У каждого ребёнка отдельные календарь, расходы, заметки и история.
        </div>

        ${db.children.map(c=>`
            <div class="setting-item">
                <div style="min-width:0">
                    <div class="setting-title">${c.id===state.id?'🌸 ':''}${esc(c.name)}</div>
                    <div class="setting-desc">${c.id===state.id?'Сейчас выбран':'Отдельный учёт'}</div>
                </div>
                <div class="child-actions">
                    <button class="secondary" onclick="renameChild('${esc(c.id)}')">Изменить</button>
                    ${db.children.length>1?`<button class="secondary danger-btn" onclick="deleteChild('${esc(c.id)}')">Удалить</button>`:''}
                </div>
            </div>
        `).join('')}

        <button class="primary" style="margin-top:12px" onclick="addChild()">
            ＋ Добавить ребёнка
        </button>
    </div>

    <div class="section-head"><h2>Стоимость услуг</h2></div>
    <div class="card">
        ${SERVICES.map(s=>`
            <div class="setting-item">
                <div>
                    <div class="setting-title">${s.emoji} ${s.name}</div>
                    <div class="setting-desc">Стоимость за ${s.unit}</div>
                </div>
                <input class="field price-input" type="number" min="0" step="0.01"
                    value="${getTariff(s.id)}"
                    onchange="setTariff('${s.id}',this.value)">
            </div>
        `).join('')}

        <div class="muted" style="margin-top:10px">
            Эти тарифы действуют только для выбранного ребёнка и применяются к его расчётам за все месяцы. У других детей цены не изменятся.
        </div>
    </div>

    <div class="section-head"><h2>Учёт за ${fmtMonth(shown)}</h2></div>
    <div class="card">
        <div class="setting-title">Способ ведения учёта</div>
        <div class="muted" style="margin:5px 0 12px">
            Календарь и ручной ввод взаимоисключающие — суммы не задваиваются.
        </div>
        <div class="button-row">
            <button class="secondary" onclick="setMode('calendar')">🗓️ Календарь</button>
            <button class="secondary" onclick="setMode('manual')">✍️ Вручную</button>
        </div>
    </div>

    <div class="section-head"><h2>Резервная копия</h2></div>
    <div class="card">
        <button class="primary" onclick="exportData()">⬇️ Экспортировать данные</button>
        <label class="secondary" style="display:block;text-align:center;margin-top:10px;cursor:pointer">
            ⬆️ Импортировать данные
            <input type="file" accept="application/json,.json" hidden
                onchange="importData(this.files[0])">
        </label>
        <div class="muted" style="margin-top:10px">
            Файл JSON содержит месяцы, отметки, ручной ввод, тарифы и заметки. Храни копию отдельно от телефона.
        </div>
    </div>

    <div class="section-head"><h2>О приложении</h2></div>
    <div class="hint">
        🌼 «Мой садик» работает локально. Данные не отправляются на сервер. Установи приложение на главный экран и регулярно создавай резервные копии.
    </div>

    <button class="text-btn" style="margin-top:18px;color:#c47d73"
        onclick="resetAll()">
        Удалить все данные приложения
    </button>`;
}

function plural(n,a,b,c){
    let x=Math.abs(n)%100;
    let y=x%10;

    return x>10&&x<20?c:y>1&&y<5?b:y===1?a:c;
}

function selectDay(k){
    selectedDate=k;
    render();
}

function toggleService(id,on){
    let m=monthData();
    m.days[selectedDate]??={};

    if(on){
        m.days[selectedDate][id]=true;
    }else{
        delete m.days[selectedDate][id];
    }

    if(!Object.keys(m.days[selectedDate]).length){
        delete m.days[selectedDate];
    }

    save();
    render();
}

function clearDay(){
    let m=monthData();

    if(!m.days[selectedDate]){
        return toast('В этот день нет отметок');
    }

    if(confirm('Удалить все отметки за этот день?')){
        delete m.days[selectedDate];
        save();
        render();
        toast('Отметки удалены');
    }
}

function switchMode(){
    let m=monthData();

    if(!confirm(
        'Переключить способ учёта за этот месяц? Данные текущего способа останутся сохранёнными, но в расчёт попадёт только выбранный способ.'
    ))return;

    m.mode=m.mode==='calendar'?'manual':'calendar';

    save();
    render();
}

function setMode(mode){
    let m=monthData();

    if(m.mode!==mode&&!confirm(
        'Изменить способ учёта для этого месяца? Данные другого способа сохранятся, но не будут включены в расчёт.'
    ))return;

    m.mode=mode;

    save();
    render();

    toast('Способ учёта изменён');
}

function setTariff(id,value){
    const service=SERVICES.find(item=>item.id===id);
    const price=Number(value);

    if(!service||value.trim?.()===''||!Number.isFinite(price)||price<0){
        toast('Укажи корректную стоимость');
        render();
        return;
    }

    state.tariffs={
        ...state.tariffs,
        [id]:price
    };

    save();

    toast(`Тариф «${service.name}» для ${state.name} сохранён`);

    render();
}

function saveNotes(v){
    monthData().notes=v;
    save();
}

function setManual(id,v){
    let n=Math.max(0,Math.floor(Number(v)||0));

    monthData().manual[id]=n;

    save();
    toast('Количество сохранено');
}

function setMonthlyCount(id,v){
    let m=monthData();

    if(v.trim()===''){
        delete m.monthlyCounts[id];
    }else{
        let n=Number(v);

        if(!Number.isFinite(n)||n<0){
            toast('Укажи корректное количество');
            render();
            return;
        }

        m.monthlyCounts[id]=Math.floor(n);
    }

    save();
    render();

    toast('Месячное количество сохранено');
}

function openHistory(k){
    let [y,m]=k.split('-').map(Number);
    shown=new Date(y,m-1,1);

    go('reports');
}

function copyReport(){
    let k=monthKey(shown);
    let c=calc(k);

    let lines=[
        `Отчёт «Мой садик» — ${fmtMonth(shown)}`,
        '',
        ...SERVICES.map(s=>
            `${s.name}: ${c.counts[s.id]} × ${money(getTariff(s.id))} = ${money(c.sums[s.id])}`
        ),
        '',
        `Итого: ${money(c.total)}`
    ];

    let text=lines.join('\n');

    if(navigator.clipboard?.writeText){
        navigator.clipboard.writeText(text)
            .then(()=>toast('Отчёт скопирован'))
            .catch(()=>fallbackCopy(text));
    }else{
        fallbackCopy(text);
    }
}

function fallbackCopy(t){
    let x=document.createElement('textarea');
    x.value=t;

    document.body.append(x);
    x.select();
    document.execCommand('copy');
    x.remove();

    toast('Отчёт скопирован');
}

function exportData(){
    let blob=new Blob(
        [JSON.stringify(db,null,2)],
        {type:'application/json'}
    );

    let url=URL.createObjectURL(blob);
    let a=document.createElement('a');

    a.href=url;
    a.download=`moy-sadik-backup-${dateKey(new Date())}.json`;
    a.click();

    URL.revokeObjectURL(url);

    toast('Резервная копия подготовлена');
}

function importData(file){
    if(!file)return;

    let r=new FileReader();

    r.onload=()=>{
        try{
            let d=JSON.parse(r.result);

            if(!d||typeof d!=='object'||(
                !Array.isArray(d.children)&&(!d.months||!d.tariffs)
            )){
                throw Error();
            }

            if(!confirm('Импорт заменит текущие данные приложения. Продолжить?')){
                return;
            }

            if(Array.isArray(d.children)&&d.children.length){
                db={...fresh(),...d};
                db.children=db.children.map(normalizeChild);
                state=getActiveChild();
            }else{
                const child=freshChild('child-1','Ребёнок 1');

                child.tariffs={
                    ...child.tariffs,
                    ...(d.tariffs||{})
                };

                child.months=d.months||{};

                db={
                    version:3,
                    activeChildId:child.id,
                    children:[child]
                };

                state=child;
            }

            save();
            render();

            toast('Данные восстановлены');
        }catch{
            toast('Не удалось прочитать файл резервной копии');
        }
    };

    r.readAsText(file);
}

function resetAll(){
    if(!confirm(
        'Удалить все месяцы, тарифы и заметки? Это действие нельзя отменить.'
    ))return;

    if(!confirm(
        'Подтверди удаление всех данных. Рекомендуем сначала экспортировать резервную копию.'
    ))return;

    db=fresh();
    state=getActiveChild();

    save();
    render();

    toast('Данные удалены');
}

function toast(t){
    let el=document.getElementById('toast');

    el.textContent=t;
    el.classList.add('show');

    clearTimeout(window.toastTimer);

    window.toastTimer=setTimeout(
        ()=>el.classList.remove('show'),
        2200
    );
}

document.querySelectorAll('.tab').forEach(b=>{
    b.addEventListener('click',()=>go(b.dataset.tab));
});

document.getElementById('quickSettings').addEventListener(
    'click',
    ()=>go('settings')
);

render();

if('serviceWorker'in navigator&&location.protocol!=='file:'){
    window.addEventListener('load',()=>{
        navigator.serviceWorker.register('./sw.js').catch(()=>{});
    });
}
