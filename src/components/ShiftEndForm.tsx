import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { buildShiftForm } from '../lib/shiftReport';
import { PAGE_2_STARTS_AT } from '../lib/inventoryItems';
import type { InventoryMap } from '../types';

interface Props {
  date: string; // YYYY-MM-DD
  inventory: InventoryMap;
  preparedBy?: string;
  endedAt?: number;
  carried?: number;
  onClose: () => void;
}

// Whole numbers stay whole, halves show as 0.5, no floating-point noise.
const fmt = (n: number | null | undefined): string =>
  n === null || n === undefined ? '' : String(Math.round(n * 100) / 100);

const cols = ['Beginning', 'Deliveries', 'Sales', 'Pullout', 'Ending', 'Actual Count'];

/**
 * The paper "Orlando's Grill" inventory form, filled in automatically when the shift ends.
 * Same columns and same row order as the paper. Print it or save it as PDF.
 */
export default function ShiftEndForm({ date, inventory, preparedBy, endedAt, carried, onClose }: Props) {
  const sections = buildShiftForm(inventory);
  const dateLabel = format(parseISO(date), 'MM/dd/yy');

  return createPortal(
    <div className="shift-overlay fixed inset-0 z-[100] bg-black/70 overflow-y-auto p-3 sm:p-6">
      {/* Print: hide the app, show only the form (the form lives outside #root on purpose). */}
      <style>{`
        @media print {
          #root { display: none !important; }
          body { background: #fff !important; }
          .shift-overlay { position: static !important; background: none !important; padding: 0 !important; overflow: visible !important; }
          .shift-form-print, .shift-form-print * { visibility: visible !important; }
          .shift-form-print { box-shadow: none !important; max-width: none !important; margin: 0 !important; }
          .shift-no-print { display: none !important; }
          .shift-page-break { break-before: page; page-break-before: always; }
          .shift-form-print tr { break-inside: avoid; }
          @page { size: legal portrait; margin: 8mm; }
        }
      `}</style>

      <div className="max-w-4xl mx-auto">
        <div className="shift-no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 mb-3 p-3 rounded-xl bg-slate-900 border border-slate-700">
          <div className="text-sm text-slate-200">
            <p className="font-semibold text-emerald-400">Shift ended</p>
            <p className="text-xs text-slate-400">
              {carried !== undefined
                ? `${carried} items carried to the next shift's Beginning (to be verified before the first sale).`
                : 'End-of-shift inventory form.'}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => window.print()}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-[#2b1a0e] text-sm font-semibold"
            >
              <Printer className="w-4 h-4" /> Print / Save PDF
            </button>
            <button
              onClick={onClose}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold"
            >
              <X className="w-4 h-4" /> Close
            </button>
          </div>
        </div>

        <div className="shift-form-print bg-white text-black rounded-lg shadow-xl p-4 sm:p-6">
          <div className="text-center">
            <h1 className="text-xl font-extrabold tracking-wide">ORLANDO&apos;S GRILL</h1>
            <p className="text-[11px] text-[#6b5444]">Diversion Road, Brgy. Socorro Catbalogan City</p>
          </div>
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 text-xs mt-3 mb-3">
            <p>
              Prepared by:{' '}
              <span className="inline-block min-w-[9rem] border-b border-black px-1 font-semibold">
                {preparedBy || '\u00A0'}
              </span>
            </p>
            <p>
              Counted by: <span className="inline-block min-w-[9rem] border-b border-black">&nbsp;</span>
            </p>
            <p>
              Date: <span className="font-semibold text-red-700">{dateLabel}</span>
              {endedAt ? <span className="text-slate-500"> · ended {format(endedAt, 'h:mm a')}</span> : null}
            </p>
          </div>

          {sections.map((section) => (
            <table
              key={section.title}
              className={`w-full border-collapse text-[11px] mb-2 ${
                section.title === PAGE_2_STARTS_AT ? 'shift-page-break' : ''
              }`}
            >
              <thead>
                <tr className="bg-[#4a3425] text-white">
                  <th className="border border-[#6b5444] px-1.5 py-1 text-left uppercase w-[34%]">{section.title}</th>
                  {cols.map((c) => (
                    <th key={c} className="border border-[#6b5444] px-1 py-1 text-center font-semibold">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {section.rows.map((r) => (
                  <tr key={r.id}>
                    <td
                      className={`border border-[#b9a78f] py-[3px] pr-1 uppercase ${
                        r.isSub ? 'pl-5 text-[#6b5444]' : 'pl-1.5 font-medium'
                      }`}
                    >
                      {r.name}
                    </td>
                    <td className="border border-[#b9a78f] px-1 text-center">{fmt(r.beginning)}</td>
                    <td className="border border-[#b9a78f] px-1 text-center">{fmt(r.deliveries)}</td>
                    <td className="border border-[#b9a78f] px-1 text-center">{fmt(r.sales)}</td>
                    <td className="border border-[#b9a78f] px-1 text-center">{fmt(r.pullout)}</td>
                    <td className="border border-[#b9a78f] px-1 text-center font-bold">{fmt(r.ending)}</td>
                    <td className="border border-[#b9a78f] px-1 text-center">{fmt(r.actual)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}
