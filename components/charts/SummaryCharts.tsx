'use client';

import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CATEGORY_META } from '@/components/expenses/ExpenseModal';
import { formatShortDate } from '@/lib/dates';
import { formatMoney, fromMinorUnits } from '@/lib/money';
import type { TripAnalytics, TripMember } from '@/lib/types';

const CHART_COLORS = [
  '#1F3D2B',
  '#3A7D56',
  '#8A5A32',
  '#2C5E6B',
  '#6E578C',
  '#B07D3C',
];

export function SummaryCharts({
  analytics,
  members,
  currency,
}: {
  analytics: TripAnalytics;
  members: TripMember[];
  currency: string;
}) {
  const categoryData = analytics.perCategory.map((c) => ({
    name: CATEGORY_META[c.category]?.label || c.category,
    value: fromMinorUnits(c.totalMinor),
    minor: c.totalMinor,
    percentage: c.percentage,
  }));

  const dayData = analytics.perDay.map((d) => ({
    day: formatShortDate(d.date),
    amount: fromMinorUnits(d.totalMinor),
    minor: d.totalMinor,
  }));

  const memberCompareData = members.map((m) => ({
    name: m.name,
    Paid: fromMinorUnits(analytics.perPersonPaid[m.id] ?? 0),
    Consumed: fromMinorUnits(analytics.perPersonConsumed[m.id] ?? 0),
  }));

  if (analytics.totalMinor === 0) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Category Donut Chart */}
      <div className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-5 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#1A241E] dark:text-[#EDF2EE]">
            Category Breakdown
          </h3>
          <p className="text-xs text-[#5C665E] dark:text-[#9AA89F]">
            Share of total trip spending by category
          </p>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={categoryData}
                dataKey="value"
                nameKey="name"
                innerRadius={56}
                outerRadius={88}
                paddingAngle={3}
              >
                {categoryData.map((_, idx) => (
                  <Cell
                    key={`cell-${idx}`}
                    fill={CHART_COLORS[idx % CHART_COLORS.length]}
                  />
                ))}
              </Pie>
              <Tooltip
                formatter={(val) =>
                  formatMoney(Math.round(Number(val) * 100), currency)
                }
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-[#F0EFE9] dark:border-[#203027]">
          {analytics.perCategory.map((item, idx) => (
            <div key={item.category} className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[#34453B] dark:text-[#B8C7BE] truncate">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                />
                {CATEGORY_META[item.category]?.label || item.category}
              </span>
              <span className="font-tabular font-semibold text-[#1A241E] dark:text-white shrink-0">
                {item.percentage}%
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Day-wise Spending Trend */}
      <div className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-5 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#1A241E] dark:text-[#EDF2EE]">
            Day-Wise Spending Trend
          </h3>
          <p className="text-xs text-[#5C665E] dark:text-[#9AA89F]">
            Daily expense totals across the itinerary
          </p>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dayData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} width={54} />
              <Tooltip
                formatter={(val) =>
                  formatMoney(Math.round(Number(val) * 100), currency)
                }
              />
              <Bar dataKey="amount" name="Spent" fill="#1F3D2B" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Paid vs Consumed Grouped Bar Chart */}
      <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-5 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#1A241E] dark:text-[#EDF2EE]">
            Paid vs. Consumed Share per Traveler
          </h3>
          <p className="text-xs text-[#5C665E] dark:text-[#9AA89F]">
            Compares out-of-pocket payments against actual consumed trip share
          </p>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={memberCompareData}
              margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 11 }} width={58} />
              <Tooltip
                formatter={(val) =>
                  formatMoney(Math.round(Number(val) * 100), currency)
                }
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Paid" fill="#1F3D2B" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Consumed" fill="#6AA881" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
