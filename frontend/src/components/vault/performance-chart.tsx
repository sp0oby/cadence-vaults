"use client";

import { useMemo } from "react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useVaultData } from "@/hooks/useVaultData";
import type { VaultConfig } from "@/lib/contracts/addresses";
import { formatUsd } from "@/lib/utils";

interface Props {
  vault: VaultConfig;
}

export function PerformanceChart({ vault }: Props) {
  const data = useVaultData(vault);
  const aprBps = data.aprBps !== undefined ? Number(data.aprBps) : 500;

  const series = useMemo(() => {
    const principal = 1_000;
    const dailyRate = aprBps / 10_000 / 365;
    return Array.from({ length: 365 }, (_, day) => ({
      day,
      value: principal * (1 + dailyRate * day),
    }));
  }, [aprBps]);

  const finalValue = series[series.length - 1].value;
  const projectedYield = finalValue - 1_000;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Projected Performance</CardTitle>
        <CardDescription>Forward projection of $1,000 deposited today at current APR</CardDescription>
        <CardAction>
          <Badge className="bg-success/10 text-success border border-success/30">+{formatUsd(projectedYield)} / yr</Badge>
        </CardAction>
      </CardHeader>
      <CardContent>
        <div className="h-[200px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ top: 10, right: 8, left: -8, bottom: 0 }}>
              <defs>
                <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--chart-1))" stopOpacity={0.18} />
                  <stop offset="100%" stopColor="hsl(var(--chart-1))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="day"
                axisLine={false}
                tickLine={false}
                tickMargin={8}
                tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                ticks={[0, 90, 180, 270, 365]}
                tickFormatter={(d) => (d === 0 ? "Today" : `${d}d`)}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tickMargin={4}
                tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                tickFormatter={(v) => `$${(v / 1000).toFixed(2)}k`}
                domain={["dataMin - 5", "dataMax + 5"]}
              />
              <Tooltip
                cursor={{ stroke: "hsl(var(--border))", strokeWidth: 1 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const point = payload[0].payload as { day: number; value: number };
                  return (
                    <div className="rounded-md border bg-popover px-3 py-2 shadow-lg text-xs">
                      <div className="text-muted-foreground">Day {point.day}</div>
                      <div className="font-semibold tabular-nums">{formatUsd(point.value)}</div>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke="hsl(var(--chart-1))"
                strokeWidth={2}
                fill="url(#chartFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
