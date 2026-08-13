import { useRef, useState } from 'react';
import Papa from 'papaparse';
import { toast } from 'sonner';
import { Upload, Download, Info } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface Props {
  college: 'SJCE' | 'SJIT' | 'CIT' | 'KPR';
}

const DAY_NAMES: Record<string, number> = {
  sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2,
  wednesday: 3, wed: 3, thursday: 4, thu: 4, thurs: 4,
  friday: 5, fri: 5, saturday: 6, sat: 6,
};

function parseDayOfWeek(raw: string): number | null {
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    const n = parseInt(trimmed, 10);
    return n >= 0 && n <= 6 ? n : null;
  }
  return DAY_NAMES[trimmed.toLowerCase()] ?? null;
}

interface ParsedRow {
  building_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  expected_headcount: number;
  class_name: string | null;
}

const TEMPLATE_CSV = `building_id,day_of_week,start_time,end_time,expected_headcount,class_name
sjce-cse-block,Monday,09:00,10:00,60,CSE 3rd Year - Data Structures
sjce-cse-block,Monday,10:00,11:00,60,CSE 3rd Year - Operating Systems
sjce-library,Monday,08:00,20:00,120,General Study Hours
`;

const TimetableUpload = ({ college }: Props) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [lastResult, setLastResult] = useState<{ inserted: number; skipped: number } | null>(null);

  const downloadTemplate = () => {
    const blob = new Blob([TEMPLATE_CSV], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'timetable-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFile = (file: File) => {
    setUploading(true);
    setLastResult(null);

    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        const rows: ParsedRow[] = [];
        let skipped = 0;

        for (const raw of results.data) {
          const buildingId = raw.building_id?.trim();
          const dayOfWeek = raw.day_of_week ? parseDayOfWeek(raw.day_of_week) : null;
          const startTime = raw.start_time?.trim();
          const endTime = raw.end_time?.trim();
          const headcount = raw.expected_headcount ? parseInt(raw.expected_headcount, 10) : NaN;

          if (!buildingId || dayOfWeek === null || !startTime || !endTime || Number.isNaN(headcount)) {
            skipped++;
            continue;
          }

          rows.push({
            building_id: buildingId,
            day_of_week: dayOfWeek,
            start_time: startTime.length === 5 ? `${startTime}:00` : startTime,
            end_time: endTime.length === 5 ? `${endTime}:00` : endTime,
            expected_headcount: headcount,
            class_name: raw.class_name?.trim() || null,
          });
        }

        if (rows.length === 0) {
          setUploading(false);
          toast.error('No valid rows found', {
            description: 'Check that your CSV has building_id, day_of_week, start_time, end_time, expected_headcount columns.',
          });
          return;
        }

        const { error } = await supabase.from('timetable_slots').insert(
          rows.map(r => ({ ...r, college }))
        );

        setUploading(false);
        if (error) {
          toast.error('Upload failed', { description: error.message });
          return;
        }

        setLastResult({ inserted: rows.length, skipped });
        toast.success(`Imported ${rows.length} timetable slots for ${college}`, {
          description: skipped > 0 ? `${skipped} rows skipped (missing/invalid fields)` : undefined,
        });
      },
      error: (err) => {
        setUploading(false);
        toast.error('Could not read file', { description: err.message });
      },
    });

    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="glass-card p-5">
      <div className="flex items-center gap-2 mb-1">
        <Upload className="w-4 h-4 text-primary" />
        <h3 className="font-ui text-xs tracking-widest text-foreground">IMPORT CLASS TIMETABLE</h3>
      </div>
      <p className="text-[11px] text-muted-foreground/60 mb-4">
        Powers the accurate occupancy baseline on the Occupancy and Heatmap tabs for {college}. Re-upload any time the timetable changes — new rows are added, they don't replace old ones automatically.
      </p>

      <div className="flex flex-wrap gap-2 mb-3">
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="px-4 py-2 rounded-lg bg-primary/20 text-primary border border-primary/30 font-ui text-[10px] tracking-widest hover:bg-primary/30 transition-all disabled:opacity-50"
        >
          {uploading ? 'IMPORTING...' : 'UPLOAD CSV'}
        </button>
        <button
          onClick={downloadTemplate}
          className="px-4 py-2 rounded-lg text-muted-foreground/60 border border-border font-ui text-[10px] tracking-widest hover:text-foreground hover:border-primary/30 transition-all flex items-center gap-1.5"
        >
          <Download className="w-3 h-3" /> TEMPLATE CSV
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".csv"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
      />

      {lastResult && (
        <p className="text-[10px] text-aurora-3 mb-2">
          Imported {lastResult.inserted} slots{lastResult.skipped > 0 ? `, skipped ${lastResult.skipped} invalid rows` : ''}.
        </p>
      )}

      <div className="flex items-start gap-1.5 text-[10px] text-muted-foreground/40 mt-2">
        <Info className="w-3 h-3 shrink-0 mt-0.5" />
        <p>
          building_id must match an id from the Map/Navigate tab (e.g. "sjce-cse-block") — check the URL or ask, since these aren't shown elsewhere in the UI yet. day_of_week can be a name (Monday) or number (0=Sunday).
        </p>
      </div>
    </div>
  );
};

export default TimetableUpload;
