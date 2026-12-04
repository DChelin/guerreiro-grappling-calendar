import { useCallback, useEffect, useMemo, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin from '@fullcalendar/interaction';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Clock3, MapPin, Menu, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { fetchCalendarData, TIME_ZONE } from './lib/calendar.js';
import { hasSupabaseConfig, supabase } from './lib/supabase.js';

const fmt = (value, options) => new Intl.DateTimeFormat('en-ZA', { timeZone: TIME_ZONE, ...options }).format(value);
const timeFmt = (value) => fmt(value, { hour: '2-digit', minute: '2-digit', hour12: false });

export default function App() {
  const [calendarApi, setCalendarApi] = useState(null);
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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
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
    ? events.filter(e => activeCategories.includes(e.extendedProps?.category))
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

  const openEvent = (info) => setSelected(info.event);
  const eventContent = (info) => <div className="event-content"><span className="event-time">{timeFmt(info.event.start)}</span><span className="event-name">{info.event.title}</span></div>;

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="#" aria-label="Guerreiro Grappling home">
        <div className="brand-mark">G</div>
        <div><span className="brand-name">GUERREIRO</span><span className="brand-sub">GRAPPLING</span></div>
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
          <div className="hero-meta"><span><MapPin size={15}/> Guerreiro Grappling</span><span><Clock3 size={15}/> South African time</span></div>
        </div>
        <div className="hero-stamp"><span>DISCIPLINE</span><strong>OVER</strong><span>EVERYTHING</span><b>GG / 01</b></div>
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
            plugins={[dayGridPlugin,timeGridPlugin,listPlugin,interactionPlugin]}
            initialView="timeGridWeek"
            headerToolbar={false}
            height="auto"
            firstDay={1}
            weekends={true}
            allDaySlot={false}
            slotMinTime="06:00:00"
            slotMaxTime="22:00:00"
            slotDuration="00:30:00"
            nowIndicator={true}
            expandRows={true}
            stickyHeaderDates={true}
            timeZone={TIME_ZONE}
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
      <button className="primary-action" onClick={() => setSelected(null)}>GOT IT</button>
    </section></div>}

    {showAdmin && <div className="modal-backdrop" onClick={() => setShowAdmin(false)}><section className="class-modal admin-modal" onClick={e => e.stopPropagation()}>
      <button className="modal-close" onClick={() => setShowAdmin(false)} aria-label="Close"><X/></button>
      <div className="eyebrow dark">RESTRICTED AREA</div><h3>{session ? 'Admin access active' : 'Admin login'}</h3>
      {!hasSupabaseConfig ? <p>Connect the Supabase project and configure the administrator account to enable secure login.</p> : session ? <><p>You are signed in. The class management workspace is the next build milestone.</p><button className="primary-action" onClick={() => supabase.auth.signOut()}>SIGN OUT</button></> : <form onSubmit={login} className="login-form"><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required/></label>{loginError && <p className="form-error">{loginError}</p>}<button className="primary-action" type="submit">SIGN IN</button></form>}
    </section></div>}
  </div>;
}