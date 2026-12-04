import { DateTime } from 'luxon';

export const TIME_ZONE = 'Africa/Johannesburg';

export const demoCategories = [
  { id: 'adult-bjj', slug: 'adult-bjj', name: 'Adult BJJ', colour: '#2563eb' },
  { id: 'adult-competition', slug: 'adult-competition', name: 'Adult Competition Classes', colour: '#d4af37' },
  { id: 'junior-bjj', slug: 'junior-bjj', name: 'Junior BJJ', colour: '#16a34a' },
  { id: 'tiny-kids', slug: 'tiny-kids', name: 'Tiny Kids', colour: '#0d9488' },
  { id: 'mma', slug: 'mma', name: 'MMA', colour: '#dc2626' },
  { id: 'kickboxing', slug: 'kickboxing', name: 'Kickboxing', colour: '#ea580c' },
  { id: 'mma-kb-sparring', slug: 'mma-kb-sparring', name: 'MMA / KB Sparring', colour: '#9333ea' },
  { id: 'ladies', slug: 'ladies', name: 'Ladies Only', colour: '#db2777' },
  { id: 'open-mat', slug: 'open-mat', name: 'Open Mat', colour: '#64748b' },
];

const schedule = [
  ['Adults No-Gi','adult-bjj',1,'12:00','13:00'],
  ['Juniors Gi','junior-bjj',1,'16:30','17:30'],
  ['Adults No-Gi','adult-bjj',1,'18:30','19:30'],
  ['Juniors No-Gi','junior-bjj',2,'16:30','17:30'],
  ['MMA','mma',2,'17:30','18:30'],
  ['Adults Gi','adult-bjj',2,'18:30','19:30'],
  ['Kickboxing','kickboxing',2,'18:30','19:30'],
  ['Tiny Kids','tiny-kids',3,'13:30','14:10'],
  ['Juniors Gi','junior-bjj',3,'16:30','17:30'],
  ['MMA / KB Sparring','mma-kb-sparring',3,'17:30','18:30'],
  ['Adults No-Gi','adult-bjj',3,'18:30','19:30'],
  ['Juniors No-Gi','junior-bjj',4,'16:30','17:30'],
  ['Adults Gi','adult-bjj',4,'18:30','19:30'],
  ['Kickboxing','kickboxing',4,'18:30','19:30'],
  ['Adults Gi','adult-bjj',5,'12:00','13:00'],
  ['Ladies Only','ladies',5,'18:00','19:00'],
  ['Juniors No-Gi','junior-bjj',6,'08:30','09:30'],
  ['Tiny Kids','tiny-kids',6,'09:30','10:10'],
  ['Open Mat','open-mat',6,'10:15','11:30'],
];

const zonedDate = (value) => DateTime.fromJSDate(value, { zone: TIME_ZONE }).startOf('day');
const isoDate = (value) => value.toISODate();

export function makeDemoEvents(start, end, hidden = []) {
  const events = [];
  const last = zonedDate(end);
  for (let cursor = zonedDate(start); cursor < last; cursor = cursor.plus({ days: 1 })) {
    const weekday = cursor.weekday % 7; // Luxon: Monday=1 ... Sunday=7; schedule: Sunday=0
    for (const [title, slug, day, from, to] of schedule) {
      if (day !== weekday || hidden.includes(slug)) continue;
      const date = isoDate(cursor);
      events.push({
        id: `demo-${date}-${slug}-${from.replace(':','')}-${title.replace(/[^a-z]/gi,'')}`,
        title, start: `${date}T${from}:00+02:00`, end: `${date}T${to}:00+02:00`,
        backgroundColor: demoCategories.find(c => c.slug === slug)?.colour || '#2563eb',
        borderColor: 'transparent',
        extendedProps: { category: slug, categoryName: demoCategories.find(c => c.slug === slug)?.name, location: 'Guerreiro Grappling', demo: true }
      });
    }
  }
  return events;
}

export async function fetchCalendarData(start, end) {
  const { supabase } = await import('./supabase.js');
  if (!supabase) return { events: makeDemoEvents(start, end), categories: demoCategories, demo: true };
  const [seriesResult, exceptionsResult, categoriesResult, closuresResult] = await Promise.all([
    supabase.from('class_series').select('*, class_categories(id,slug,name,colour)').eq('is_active', true),
    supabase.from('class_exceptions').select('series_id,occurrence_date,status,reason,title,start_at,end_at'),
    supabase.from('class_categories').select('*').order('name'),
    supabase.from('gym_closures').select('start_date,end_date,reason')
  ]);
  if (seriesResult.error) throw seriesResult.error;
  if (exceptionsResult.error) throw exceptionsResult.error;
  if (categoriesResult.error) throw categoriesResult.error;
  if (closuresResult.error) throw closuresResult.error;
  const closures = closuresResult.data || [];

  const events = [];
  const first = zonedDate(start);
  const last = zonedDate(end);
  for (const series of seriesResult.data || []) {
    const anchor = DateTime.fromISO(series.start_date, { zone: TIME_ZONE }).startOf('day');
    let day = (first > anchor ? first : anchor);
    const offset = (series.weekday - (day.weekday % 7) + 7) % 7;
    day = day.plus({ days: offset });
    for (; day < last; day = day.plus({ weeks: 1 })) {
      const key = isoDate(day);
      if (series.end_date && key > series.end_date) continue;
      if (closures.some(closure => key >= closure.start_date && key <= closure.end_date)) continue;
      const exception = (exceptionsResult.data || []).find(x => x.series_id === series.id && x.occurrence_date === key);
      if (exception?.status === 'cancelled') continue;
      const cat = series.class_categories || {};
      events.push({
        id: `${series.id}-${key}`,
        title: exception?.title || series.title,
        start: exception?.start_at || `${key}T${series.start_time}+02:00`,
        end: exception?.end_at || `${key}T${series.end_time}+02:00`,
        backgroundColor: cat.colour || '#2563eb',
        borderColor: 'transparent',
        extendedProps: { category: cat.slug, categoryName: cat.name, location: series.location, instructor: series.instructor, description: series.description, seriesId: series.id, occurrenceDate: key, exceptionReason: exception?.reason }
      });
    }
  }
  for (const closure of closures) {
    const closureStart = DateTime.fromISO(closure.start_date, { zone: TIME_ZONE }).startOf('day');
    const closureEndExclusive = DateTime.fromISO(closure.end_date, { zone: TIME_ZONE }).startOf('day').plus({ days: 1 });
    if (closureEndExclusive <= first || closureStart >= last) continue;
    events.push({
      id: `gym-closure-${closure.start_date}-${closure.end_date}`,
      title: 'GYM CLOSED',
      start: closureStart.toISODate(),
      end: closureEndExclusive.toISODate(),
      allDay: true,
      backgroundColor: '#9f2f2f',
      borderColor: '#7e2424',
      classNames: ['gym-closure-event'],
      extendedProps: { isClosure: true, closureReason: closure.reason || 'Gym closed' }
    });
  }
  return { events, categories: categoriesResult.data || [], demo: false };
}
