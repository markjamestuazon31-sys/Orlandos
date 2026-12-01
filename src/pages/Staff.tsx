import { useEffect, useState } from 'react';
import { Users, Plus, Trash2, Save } from 'lucide-react';
import {
  getTodayDate,
  ensureDailyRecord,
  subscribeToDaily,
  saveStaff,
} from '../lib/dailyService';
import type { StaffMember } from '../types';

const ROLES: StaffMember['role'][] = [
  'Cashier',
  'Cook',
  'Server',
  'Manager',
  'Other',
];

export default function Staff() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [name, setName] = useState('');
  const [role, setRole] = useState<StaffMember['role']>('Server');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const date = getTodayDate();

  useEffect(() => {
    let unsub = () => {};
    (async () => {
      await ensureDailyRecord(date);
      unsub = subscribeToDaily(date, (data) => {
        if (data?.staff) {
          setStaff(data.staff);
        }
      });
    })();
    return () => unsub();
  }, [date]);

  const addStaff = () => {
    if (!name.trim()) return;
    const newMember: StaffMember = {
      id: crypto.randomUUID(),
      name: name.trim(),
      role,
      timeIn: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    setStaff((prev) => [...prev, newMember]);
    setName('');
  };

  const removeStaff = (id: string) => {
    setStaff((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage('');
    try {
      await saveStaff(date, staff);
      setMessage('Staff list saved!');
      setTimeout(() => setMessage(''), 3000);
    } catch {
      setMessage('Error saving staff.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#2b1a0e] flex items-center gap-2">
            <Users className="w-7 h-7 text-orange-400" />
            Staff / Shift
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            Who is working today
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-semibold rounded-xl disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Staff'}
        </button>
      </div>

      {message && (
        <div className="p-3 rounded-xl text-sm bg-emerald-500/20 text-emerald-300">
          {message}
        </div>
      )}

      {/* Add form */}
      <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-5">
        <h3 className="font-semibold text-[#2b1a0e] mb-4">Add Staff Member</h3>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            placeholder="Full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addStaff()}
            className="flex-1 px-4 py-2.5 bg-slate-900/60 border border-slate-700 rounded-xl text-[#2b1a0e] placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as StaffMember['role'])}
            className="px-4 py-2.5 bg-slate-900/60 border border-slate-700 rounded-xl text-[#2b1a0e] focus:outline-none focus:ring-2 focus:ring-orange-500/50"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <button
            onClick={addStaff}
            className="flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-700 hover:bg-slate-600 text-[#2b1a0e] rounded-xl"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </div>
      </div>

      {/* List */}
      <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-5">
        <h3 className="font-semibold text-[#2b1a0e] mb-4">
          Today's Team ({staff.length})
        </h3>
        {staff.length === 0 ? (
          <p className="text-slate-500 text-sm text-center py-8">
            No staff added yet
          </p>
        ) : (
          <div className="space-y-2">
            {staff.map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between p-4 bg-slate-900/50 rounded-xl"
              >
                <div>
                  <p className="font-medium text-[#2b1a0e]">{member.name}</p>
                  <p className="text-xs text-slate-500">
                    {member.role}
                    {member.timeIn && ` • In: ${member.timeIn}`}
                  </p>
                </div>
                <button
                  onClick={() => removeStaff(member.id)}
                  className="p-2 text-slate-500 hover:text-red-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
