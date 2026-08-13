import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface CampusEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  venue: string;
  college: 'SJCE' | 'SJIT' | 'CIT' | 'KPR';
  category: string;
  capacity: number;
  registered: number;
  addedByAdmin: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function fromRow(row: any): CampusEvent {
  return {
    id: row.id,
    title: row.title,
    date: row.date,
    time: row.time,
    venue: row.venue,
    college: row.college,
    category: row.category,
    capacity: row.capacity,
    registered: row.registered,
    addedByAdmin: row.added_by_admin,
  };
}

/**
 * Shared, realtime event list backed by the `events` table (see
 * supabase/migrations). Every browser sees the same data — an event an
 * admin adds shows up for everyone within a second or two, no refresh
 * needed. Reads are open to anyone; inserts/deletes are enforced
 * server-side (RLS) to admins only, so addEvent/deleteEvent below can
 * fail with a permissions error if called while signed out.
 */
export function useEvents(): [CampusEvent[], typeof addEventImpl, typeof deleteEventImpl] {
  const [events, setEvents] = useState<CampusEvent[]>([]);

  useEffect(() => {
    let active = true;

    supabase
      .from('events')
      .select('*')
      .order('date', { ascending: true })
      .then(({ data, error }) => {
        if (!active || error || !data) return;
        setEvents(data.map(fromRow));
      });

    const channel = supabase
      .channel('events-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'events' },
        (payload) => {
          setEvents(prev => {
            if (payload.eventType === 'INSERT') {
              const next = fromRow(payload.new);
              return prev.some(e => e.id === next.id) ? prev : [...prev, next];
            }
            if (payload.eventType === 'UPDATE') {
              return prev.map(e => (e.id === payload.new.id ? fromRow(payload.new) : e));
            }
            if (payload.eventType === 'DELETE') {
              return prev.filter(e => e.id !== payload.old.id);
            }
            return prev;
          });
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, []);

  return [events, addEventImpl, deleteEventImpl];
}

async function addEventImpl(partial: Omit<CampusEvent, 'id' | 'addedByAdmin'>): Promise<void> {
  const { error } = await supabase.from('events').insert({
    title: partial.title,
    date: partial.date,
    time: partial.time,
    venue: partial.venue,
    college: partial.college,
    category: partial.category,
    capacity: partial.capacity,
    registered: partial.registered,
  });
  if (error) throw error;
}

async function deleteEventImpl(id: string): Promise<void> {
  const { error } = await supabase.from('events').delete().eq('id', id);
  if (error) throw error;
}
