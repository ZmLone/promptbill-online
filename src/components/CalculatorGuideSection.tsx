import React from 'react';
import Link from 'next/link';
import type { CalculatorGuideData } from '@/lib/calculatorGuides';

interface CalculatorGuideSectionProps {
  guide: CalculatorGuideData;
}

export function CalculatorGuideSection({ guide }: CalculatorGuideSectionProps) {
  return (
    <section
      aria-labelledby={`guide-heading-${guide.toolId}`}
      className="mx-auto mt-8 max-w-6xl rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-8 shadow-2xs space-y-6"
    >
      <div className="space-y-1">
        <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
          Guide, Formulas &amp; Worked Example
        </p>
        <h2
          id={`guide-heading-${guide.toolId}`}
          className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-950"
        >
          {guide.heading}
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs sm:text-sm">
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
          <h3 className="font-bold text-slate-950">How to Use This Calculator</h3>
          <ol className="list-decimal pl-4 space-y-1.5 text-slate-700 leading-relaxed">
            {guide.howToUse.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
          <h3 className="font-bold text-slate-950">Formulas &amp; Assumptions</h3>
          <div className="space-y-2.5">
            {guide.formulas.map((f, i) => (
              <div key={i} className="space-y-0.5">
                <div className="font-semibold text-slate-900">{f.label}</div>
                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-800">
                  {f.expression}
                </div>
                {f.note ? <p className="text-[11px] text-slate-600">{f.note}</p> : null}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 sm:p-5 space-y-2 text-xs sm:text-sm">
        <h3 className="font-bold text-emerald-950">{guide.workedExample.title}</h3>
        <p className="text-slate-700">
          <span className="font-semibold text-slate-900">Inputs:</span> {guide.workedExample.inputs}
        </p>
        <p className="text-slate-700 font-mono text-[11px] sm:text-xs break-words">
          <span className="font-sans font-semibold text-slate-900">Calculation:</span>{' '}
          {guide.workedExample.calculation}
        </p>
        <p className="font-semibold text-emerald-950">
          Result: <span className="font-mono">{guide.workedExample.result}</span>
        </p>
        <p className="text-[11px] text-slate-600">{guide.workedExample.sourceNote}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs sm:text-sm">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
          <h3 className="font-bold text-slate-950">Interpreting Results</h3>
          <ul className="list-disc pl-4 space-y-1.5 text-slate-700 leading-relaxed">
            {guide.interpretation.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
          <h3 className="font-bold text-slate-950">Limitations &amp; Caveats</h3>
          <ul className="list-disc pl-4 space-y-1.5 text-slate-700 leading-relaxed">
            {guide.limitations.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4 text-xs">
        <span className="font-semibold text-slate-600 mr-1">Related resources:</span>
        {guide.relatedLinks.map((lnk) => (
          <Link
            key={lnk.href}
            href={lnk.href}
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-800 hover:border-emerald-700 hover:text-emerald-900"
          >
            {lnk.label} →
          </Link>
        ))}
      </div>
    </section>
  );
}
