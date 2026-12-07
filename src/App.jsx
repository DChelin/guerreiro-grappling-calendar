import { useCallback, useEffect, useMemo, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin from '@fullcalendar/interaction';
import luxonPlugin from '@fullcalendar/luxon3';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Clock3, MapPin, Menu, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { fetchCalendarData, TIME_ZONE } from './lib/calendar.js';
import { hasSupabaseConfig, supabase } from './lib/supabase.js';

const fmt = (value, options) => new Intl.DateTimeFormat('en-ZA', { timeZone: TIME_ZONE, ...options }).format(value);
const timeFmt = (value) => fmt(value, { hour: '2-digit', minute: '2-digit', hour12: false });

function OccurrenceActions({ event, onDone }) {
  const [reason,setReason]=useState(''); const [busy,setBusy]=useState(false); const [message,setMessage]=useState('');
  const cancel=async()=>{setBusy(true);const {error}=await supabase.from('class_exceptions').upsert({series_id:event.extendedProps.seriesId,occurrence_date:event.extendedProps.occurrenceDate,status:'cancelled',reason:reason||null},{onConflict:'series_id,occurrence_date'});setBusy(false);if(error)setMessage(error.message);else onDone();};
  const reinstate=async()=>{setBusy(true);const {error}=await supabase.from('class_exceptions').delete().eq('series_id',event.extendedProps.seriesId).eq('occurrence_date',event.extendedProps.occurrenceDate);setBusy(false);if(error)setMessage(error.message);else onDone();};
  return <div className="occurrence-actions"><div className="eyebrow dark">ADMIN · THIS OCCURRENCE ONLY</div><input placeholder="Cancellation reason (optional)" value={reason} onChange={e=>setReason(e.target.value)}/><button className="primary-action" disabled={busy} onClick={cancel}>CANCEL THIS CLASS</button><button className="secondary-action" disabled={busy} onClick={reinstate}>REINSTATE / CLEAR EXCEPTION</button>{message&&<p className="form-error">{message}</p>}</div>;
}

function AdminWorkspace({ onSignOut }) {
  const empty={title:'',category_id:'',weekday:'1',start_time:'18:30',end_time:'19:30',start_date:'2024-01-01',repeat:'weekly',location:'Guerreiro Grappling',instructor:'',description:''};
  const [rows,setRows]=useState([]);const [categories,setCategories]=useState([]);const [form,setForm]=useState(empty);const [editing,setEditing]=useState(null);const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');const [closures,setClosures]=useState([]);const [closureForm,setClosureForm]=useState({start_date:'',end_date:'',reason:'Gym closed'});const [closureBusy,setClosureBusy]=useState(false);
  const refresh=async()=>{const [a,b,c]=await Promise.all([supabase.from('class_series').select('*,class_categories(name)').order('weekday').order('start_time'),supabase.from('class_categories').select('*').order('name'),supabase.from('gym_closures').select('*').order('start_date',{ascending:false})]);if(a.error||b.error||c.error)setMessage(a.error?.message||b.error?.message||c.error?.message);else{setRows(a.data||[]);setCategories(b.data||[]);setClosures(c.data||[]);if(!form.category_id&&b.data?.length)setForm(f=>({...f,category_id:b.data[0].id}));}};
  useEffect(()=>{refresh();},[]);
  const firstOccurrenceDate=(startDate,weekday)=>{const date=new Date(`${startDate}T00:00:00Z`);const days=(Number(weekday)-date.getUTCDay()+7)%7;date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10);};
  const save=async e=>{e.preventDefault();setBusy(true);setMessage('');const firstDate=firstOccurrenceDate(form.start_date,form.weekday);const payload={...form,weekday:Number(form.weekday),end_date:form.repeat==='never'?firstDate:null,instructor:form.instructor||null,description:form.description||null};delete payload.repeat;const result=editing?await supabase.from('class_series').update(payload).eq('id',editing):await supabase.from('class_series').insert(payload);setBusy(false);if(result.error)setMessage(result.error.message);else{setMessage('Class series saved.');setForm({...empty,category_id:categories[0]?.id||''});setEditing(null);refresh();}};
  const edit=row=>{setEditing(row.id);const firstDate=firstOccurrenceDate(row.start_date,row.weekday);setForm({title:row.title,category_id:row.category_id,weekday:String(row.weekday),start_time:row.start_time.slice(0,5),end_time:row.end_time.slice(0,5),start_date:row.start_date,repeat:row.end_date===firstDate?'never':'weekly',location:row.location||'Guerreiro Grappling',instructor:row.instructor||'',description:row.description||''});};
  const toggle=async row=>{const {error}=await supabase.from('class_series').update({is_active:!row.is_active}).eq('id',row.id);if(error)setMessage(error.message);else refresh();};
  const saveClosure=async e=>{e.preventDefault();if(!closureForm.start_date||!closureForm.end_date||closureForm.end_date<closureForm.start_date){setMessage('Choose a valid closure date range.');return;}setClosureBusy(true);setMessage('');const {error}=await supabase.from('gym_closures').insert({start_date:closureForm.start_date,end_date:closureForm.end_date,reason:closureForm.reason.trim()||'Gym closed'});setClosureBusy(false);if(error)setMessage(error.message);else{setClosureForm({start_date:'',end_date:'',reason:'Gym closed'});setMessage('Gym closure saved. Classes in this date range are now hidden from the timetable.');refresh();}};
  const deleteClosure=async id=>{const {error}=await supabase.from('gym_closures').delete().eq('id',id);if(error)setMessage(error.message);else{setMessage('Gym closure removed.');refresh();}};
  return <div className="admin-workspace"><p>Manage recurring classes. To cancel only one date, open that class on the timetable and use its occurrence controls.</p>
    <form className="admin-class-form" onSubmit={save}><h4>{editing?'Edit recurring class':'Add recurring class'}</h4>
      <label>Class name<input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
      <label>Category<select required value={form.category_id} onChange={e=>setForm({...form,category_id:e.target.value})}>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <div className="form-row"><label>Day<select value={form.weekday} onChange={e=>setForm({...form,weekday:e.target.value})}>{['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((d,i)=><option key={d} value={i}>{d}</option>)}</select></label><label>Start<input type="time" required value={form.start_time} onChange={e=>setForm({...form,start_time:e.target.value})}/></label><label>End<input type="time" required value={form.end_time} onChange={e=>setForm({...form,end_time:e.target.value})}/></label></div>
      <label>Effective from<input type="date" required value={form.start_date} onChange={e=>setForm({...form,start_date:e.target.value})}/></label><label>Repeat<select value={form.repeat} onChange={e=>setForm({...form,repeat:e.target.value})}><option value="weekly">Every week</option><option value="never">Does not repeat (one class only)</option></select></label><label>Instructor<input value={form.instructor} onChange={e=>setForm({...form,instructor:e.target.value})}/></label><label>Location<input value={form.location} onChange={e=>setForm({...form,location:e.target.value})}/></label><label>Description<textarea value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
      <button className="primary-action" disabled={busy||!categories.length}>{busy?'SAVING…':'SAVE CLASS SERIES'}</button>{editing&&<button type="button" className="secondary-action" onClick={()=>{setEditing(null);setForm({...empty,category_id:categories[0]?.id||''});}}>STOP EDITING</button>}
    </form><section className="closure-manager"><h4>Gym closures</h4><p>Close the gym for a date range. All recurring classes during those dates will be hidden from the public timetable. Your normal weekly schedule will resume automatically afterwards.</p><form className="closure-form" onSubmit={saveClosure}><div className="form-row"><label>From<input type="date" required value={closureForm.start_date} onChange={e=>setClosureForm({...closureForm,start_date:e.target.value})}/></label><label>To<input type="date" min={closureForm.start_date||undefined} required value={closureForm.end_date} onChange={e=>setClosureForm({...closureForm,end_date:e.target.value})}/></label></div><label>Reason<input value={closureForm.reason} onChange={e=>setClosureForm({...closureForm,reason:e.target.value})} placeholder="e.g. Annual break / Public holiday"/></label><button className="primary-action" disabled={closureBusy}>{closureBusy?'SAVING…':'SAVE GYM CLOSURE'}</button></form><div className="closure-list">{closures.length?closures.map(c=><div className="closure-item" key={c.id}><div><b>{c.reason||'Gym closed'}</b><small>{c.start_date===c.end_date?c.start_date:`${c.start_date} to ${c.end_date}`}</small></div><button type="button" onClick={()=>deleteClosure(c.id)}>Remove</button></div>):<p className="closure-empty">No upcoming or recorded closures.</p>}</div></section>{message&&<p className="form-message">{message}</p>}<h4>Class series ({rows.length})</h4>
    <div className="admin-series-list">{rows.map(row=><div className="admin-series" key={row.id}><div><b>{row.title}</b><small>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][row.weekday]} · {row.start_time.slice(0,5)}–{row.end_time.slice(0,5)} · {row.class_categories?.name} · {row.is_active?'Active':'Disabled'}</small></div><div className="series-actions"><button onClick={()=>edit(row)}>Edit</button><button onClick={()=>toggle(row)}>{row.is_active?'Disable':'Enable'}</button></div></div>)}</div><button className="secondary-action" onClick={onSignOut}>SIGN OUT</button>
  </div>;
}

export default function App() {
  const [calendarApi, setCalendarApi] = useState(null);
  const [initialView] = useState(() => window.matchMedia('(max-width: 700px)').matches ? 'listWeek' : 'timeGridWeek');
  const [events, setEvents] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selected, setSelected] = useState(null);
  const [activeCategories, setActiveCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewTitle, setViewTitle] = useState('');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [session, setSession] = useState(null);
  const [isCalendarAdmin, setIsCalendarAdmin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  useEffect(() => {
    if (!supabase) return;
    const verifyAdmin = async (activeSession) => {
      if (!activeSession) { setIsCalendarAdmin(false); return; }
      const { data, error } = await supabase.rpc('is_calendar_admin');
      setIsCalendarAdmin(!error && data === true);
    };
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      verifyAdmin(data.session);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      verifyAdmin(next);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const load = useCallback(async (info) => {
    setLoading(true); setError('');
    try {
      const result = await fetchCalendarData(info.start, info.end);
      setEvents(result.events); setCategories(result.categories);
      setViewTitle(info.view.title);
    } catch (e) {
      setError(e.message || 'Unable to load the timetable.');
    } finally { setLoading(false); }
  }, []);

  const visibleEvents = useMemo(() => activeCategories.length
    ? events.filter(e => e.extendedProps?.isClosure || activeCategories.includes(e.extendedProps?.category))
    : events, [events, activeCategories]);

  const changeView = (view) => calendarApi?.changeView(view);
  const move = (direction) => direction === 'today' ? calendarApi?.today() : direction === 'next' ? calendarApi?.next() : calendarApi?.prev();
  const toggleCategory = (slug) => setActiveCategories(current => current.includes(slug) ? current.filter(x => x !== slug) : [...current, slug]);

  const login = async (e) => {
    e.preventDefault(); setLoginError('');
    const { error: err } = await supabase.auth.signInWithPassword({ email, password });
    if (err) setLoginError(err.message);
    else { setShowAdmin(false); setPassword(''); }
  };

  const openEvent = (info) => { if (!info.event.extendedProps.isClosure) setSelected(info.event); };
  const eventContent = (info) => info.event.extendedProps.isClosure
    ? <div className="gym-closure-banner"><span className="closure-banner-icon">!</span><span className="closure-banner-title">GYM CLOSED</span><span className="closure-banner-reason">{info.event.extendedProps.closureReason}</span></div>
    : <div className="event-content"><span className="event-colour-dot" style={{backgroundColor:info.event.backgroundColor || '#64748b'}} aria-hidden="true"/><span className="event-category">{info.event.extendedProps.categoryName || 'CLASS'}</span><span className="event-name">{info.event.title}</span><span className="event-time">{timeFmt(info.event.start)} – {timeFmt(info.event.end)}</span></div>;

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="https://guerreirograppling.co.za/" aria-label="Guerreiro Grappling home">
        <img className="brand-logo" src="https://guerreirograppling.co.za/wp-content/uploads/2024/04/Guerreiro-Grappling-Logo-trans.png" alt="Guerreiro Grappling" />
      </a>
      <nav className={mobileMenu ? 'nav-links open' : 'nav-links'}>
        <a className="nav-active" href="#timetable" onClick={() => setMobileMenu(false)}>Timetable</a>
        <a href="https://guerreirograppling.co.za/" target="_blank" rel="noreferrer">Main website ↗</a>
      </nav>
      <button className="admin-button" onClick={() => setShowAdmin(true)}><ShieldCheck size={16}/><span>{session ? 'Admin dashboard' : 'Admin login'}</span></button>
      <button className="mobile-toggle" aria-label="Toggle navigation" onClick={() => setMobileMenu(!mobileMenu)}><Menu/></button>
    </header>

    <main id="timetable">
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="live-dot"/> TRAIN WITH PURPOSE</div>
          <h1>YOUR NEXT<br/><em>SESSION</em> STARTS HERE.</h1>
          <p>Find your class. Put in the work. Become stronger together.</p>
          <div className="hero-meta"><a className="hero-location-link" href="https://www.google.com/maps/place/guerreiro+grappling/data=!4m2!3m1!1s0x1ef6fbfa4d9c78e1:0xbf24b6fbe562f653?sa=X&ved=1t:242&ictx=111" target="_blank" rel="noopener noreferrer"><MapPin size={15}/> Guerreiro Grappling</a><span><Clock3 size={15}/> South African time</span></div>
        </div>
      </section>

      <section className="calendar-section">
        <div className="section-heading">
          <div><div className="eyebrow dark">THE WEEKLY LINE-UP</div><h2>CLASS TIMETABLE<span>.</span></h2></div>
          <div className="section-note">Show up. Level up.</div>
        </div>

        <div className="calendar-toolbar">
          <div className="date-controls">
            <button className="today-button" onClick={() => move('today')}>Today</button>
            <button className="icon-button" aria-label="Previous" onClick={() => move('prev')}><ChevronLeft/></button>
            <button className="icon-button" aria-label="Next" onClick={() => move('next')}><ChevronRight/></button>
            <strong className="date-title">{viewTitle || 'Weekly schedule'}</strong>
          </div>
          <div className="view-controls">
            <button onClick={() => changeView('timeGridWeek')}>Week</button>
            <button onClick={() => changeView('dayGridMonth')}>Month</button>
            <button onClick={() => changeView('listWeek')}>Agenda</button>
          </div>
        </div>

        <div className="category-bar">
          <span className="filter-label">FILTER CLASSES</span>
          {categories.map(c => <button key={c.id} className={activeCategories.includes(c.slug) ? 'category-chip selected' : 'category-chip'} onClick={() => toggleCategory(c.slug)}><i style={{background:c.colour}}/>{c.name}</button>)}
          {activeCategories.length > 0 && <button className="clear-filter" onClick={() => setActiveCategories([])}>Clear</button>}
        </div>

        {!hasSupabaseConfig && <div className="demo-notice"><span/> Preview schedule · Connect Supabase to publish live timetable changes.</div>}
        {error && <div className="error-notice">{error} <button onClick={() => calendarApi?.refetchEvents()}>Try again</button></div>}
        <div className={loading ? 'calendar-wrap is-loading' : 'calendar-wrap'}>
          <FullCalendar
            plugins={[dayGridPlugin,timeGridPlugin,listPlugin,interactionPlugin,luxonPlugin]}
            initialView={initialView}
            headerToolbar={false}
            height="auto"
            firstDay={1}
            weekends={true}
            allDaySlot={true}
            slotMinTime="06:00:00"
            slotMaxTime="22:00:00"
            slotDuration="00:30:00"
            nowIndicator={true}
            expandRows={true}
            stickyHeaderDates={true}
            timeZone={TIME_ZONE}
            slotEventOverlap={false}
            eventMinHeight={34}
            events={visibleEvents}
            datesSet={(info) => { setCalendarApi(info.view.calendar); load(info); }}
            eventClick={openEvent}
            eventContent={eventContent}
            dayHeaderFormat={{ weekday:'short', day:'numeric' }}
            slotLabelFormat={{ hour:'2-digit', minute:'2-digit', hour12:false }}
            eventTimeFormat={{ hour:'2-digit', minute:'2-digit', hour12:false }}
            noEventsContent="No classes scheduled for this view."
          />
          {loading && <div className="loading-overlay"><RefreshCw className="spin" size={20}/> Loading timetable</div>}
        </div>
        <div className="calendar-foot"><span><i className="legend-dot"/> Classes are shown in South African local time</span><span>Tap a class for details</span></div>
      </section>

      <section className="bottom-cta">
        <div><div className="eyebrow">READY TO GET STARTED?</div><h2>STEP ON THE MAT.</h2><p>Join the Guerreiro Grappling team and find your edge.</p></div>
        <a href="https://guerreirograppling.co.za/" target="_blank" rel="noreferrer">VISIT GUERREIRO <span>↗</span></a>
      </section>
    </main>
    <footer><span>© {new Date().getFullYear()} GUERREIRO GRAPPLING</span><span>BUILT FOR THE TEAM. POWERED BY DISCIPLINE.</span></footer>

    {selected && <div className="modal-backdrop" onClick={() => setSelected(null)}><section className="class-modal" onClick={e => e.stopPropagation()}>
      <button className="modal-close" onClick={() => setSelected(null)} aria-label="Close"><X/></button>
      <div className="eyebrow dark">CLASS DETAILS</div><h3>{selected.title}</h3>
      <div className="modal-detail"><Clock3 size={17}/><span>{fmt(selected.start,{weekday:'long',day:'numeric',month:'long'})} · {timeFmt(selected.start)} – {timeFmt(selected.end)}</span></div>
      <div className="modal-detail"><MapPin size={17}/><span>{selected.extendedProps.location || 'Guerreiro Grappling'}</span></div>
      {selected.extendedProps.categoryName && <div className="modal-category">{selected.extendedProps.categoryName}</div>}
      {selected.extendedProps.instructor && <p>Instructor: {selected.extendedProps.instructor}</p>}
      {selected.extendedProps.description && <p>{selected.extendedProps.description}</p>}
      {isCalendarAdmin && selected.extendedProps.seriesId && <OccurrenceActions event={selected} onDone={() => { setSelected(null); calendarApi?.refetchEvents(); }} />}
      <button className="primary-action" onClick={() => setSelected(null)}>GOT IT</button>
    </section></div>}

    {showAdmin && <div className="modal-backdrop" onClick={() => setShowAdmin(false)}><section className="class-modal admin-modal" onClick={e => e.stopPropagation()}>
      <button className="modal-close" onClick={() => setShowAdmin(false)} aria-label="Close"><X/></button>
      <div className="eyebrow dark">RESTRICTED AREA</div><h3>{session ? 'Admin access active' : 'Admin login'}</h3>
      {!hasSupabaseConfig ? <p>Connect the Supabase project and configure the administrator account to enable secure login.</p> : session ? <AdminWorkspace onSignOut={() => supabase.auth.signOut()} /> : <form onSubmit={login} className="login-form"><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required/></label>{loginError && <p className="form-error">{loginError}</p>}<button className="primary-action" type="submit">SIGN IN</button></form>}
    </section></div>}
  </div>;
}