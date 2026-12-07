import Link from "next/link";
import { Suspense } from "react";
import { Big, DistBar, Legend, ROLE_COLORS, ShotChart, ZoneMap } from "@/components/charts";
import { PrintButton } from "@/components/PrintButton";
import { PlayerAnalytics } from "@/components/stats/PlayerAnalytics";
import { Icon } from "@/components/icons";
import { BackLink, buttonCls, Card, LinkButton, Skeleton } from "@/components/ui";
import { getTeamReport } from "@/lib/data";
import { directions, insights, serveZones, share, type Shot } from "@/lib/engine/report";
import { eff, pct } from "@/lib/engine/stats";

export const metadata = { title: "Team report" };

export default function ReportPage({ params }: PageProps<"/teams/[id]/report">) {
  return (
    <Suspense fallback={<Skeleton rows={6} />}>
      <Report params={params} />
    </Suspense>
  );
}

const H2 = ({ children }: { children: React.ReactNode }) => <h2 className="mb-2 mt-7 font-display text-2xl font-bold">{children}</h2>;
const th = "px-1.5 py-1.5 text-right font-semibold";
const td = "px-1.5 py-1.5 text-right tabular-nums";
const dec = (v: number | null) => (v === null ? "" : v.toFixed(3).replace(/^0/, "").replace(/^-0/, "-"));

async function Report({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { team, players, matches, report: r } = await getTeamReport(id);
  const name = (j: number) => {
    const p = players.find((x) => x.jersey === j);
    return p?.name ? `#${j} ${p.name}` : `#${j}`;
  };
  const findings = insights(r, name);
  const rots = [1, 2, 3, 4, 5, 6];
  const attackers = Object.entries(r.players)
    .map(([j, p]) => ({ j: Number(j), p }))
    .filter((x) => x.p.attack.att > 0)
    .sort((a, b) => b.p.attack.att - a.p.attack.att);
  const shotsOf = (j: number) => r.shots.filter((s: Shot) => s.jersey === j);
  const servers = Object.entries(r.players).map(([j, p]) => ({ j: Number(j), p })).filter((x) => x.p.serve.att > 0).sort((a, b) => b.p.serve.att - a.p.serve.att);
  const passers = Object.entries(r.players).map(([j, p]) => ({ j: Number(j), p })).filter((x) => x.p.receive.n > 0).sort((a, b) => b.p.receive.n - a.p.receive.n);
  const totalRecv = passers.reduce((a, x) => a + x.p.receive.n, 0);

  return (
    <>
      <div className="print:hidden"><BackLink href={`/teams/${team.id}`}>{team.name}</BackLink></div>
      <div className="mb-1 flex items-center gap-3">
        <span className="h-8 w-8 shrink-0 rounded-full border-2 border-white shadow" style={{ background: team.color }} />
        <h1 className="font-display text-[34px] font-extrabold leading-none tracking-tight">{team.isOwn ? "Season report" : "Scouting report"}</h1>
      </div>
      <p className="mb-4 text-muted">
        {team.name} · {r.matches} match{r.matches === 1 ? "" : "es"} · won {r.won}, lost {r.lost} · sets {r.sets.won}–{r.sets.lost} · {r.rallies} rallies
      </p>
      {r.rallies > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-2 print:hidden">
          <PrintButton className={buttonCls("secondary", "px-3 text-sm")} />
          <a href={`/export/team/${team.id}`} download className={buttonCls("ghost", "px-3 text-sm")}>
            <Icon name="download" size={18} /> Player stats (CSV)
          </a>
        </div>
      )}

      {!r.rallies ? (
        <div className="rounded-xl border border-dashed border-line p-6 text-center">
          <p className="font-display text-2xl font-bold">Nothing scouted yet</p>
          <p className="mt-1 text-muted">Scout a match with {team.name} and this report fills itself in.</p>
          <div className="mt-4"><LinkButton href="/matches/new" icon="plus">New match</LinkButton></div>
        </div>
      ) : (
        <>
          <Card className="border-ball bg-ball/15">
            <h2 className="mb-1 font-display text-2xl font-bold">What stands out</h2>
            {findings.length ? (
              <ul className="list-disc space-y-1.5 pl-5">{findings.map((f) => <li key={f}>{f}</li>)}</ul>
            ) : (
              <p className="text-muted">No clear pattern yet. Findings appear once there are enough rallies to trust them.</p>
            )}
          </Card>

          <div className="print:hidden">
            <H2>Player by player</H2>
            <p className="-mt-1 mb-2 text-sm text-muted">Pick a player for their attacking, serving and passing across these matches.</p>
            <div className="rounded-xl bg-fzd p-3 text-white">
              <PlayerAnalytics source={{ players: r.players, shots: r.shots, attacks: r.attacks, serves: r.serves, receives: r.receives, court: r.court }} roster={players} color={team.color} />
            </div>
          </div>

          <H2>Side-out and break point</H2>
          <div className="grid grid-cols-3 gap-2">
            <Big tone="light" label="Side-out" v={pct(r.team.soWon, r.team.soAtt)} sub={`${r.team.soWon}/${r.team.soAtt}`} />
            <Big tone="light" label="Break point" v={pct(r.team.bpWon, r.team.bpAtt)} sub={`${r.team.bpWon}/${r.team.bpAtt}`} />
            <Big tone="light" label="First-ball SO" v={pct(r.team.fbsoWon, r.team.soAtt)} sub={`${r.team.fbsoWon}/${r.team.soAtt}`} />
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted">
                <tr><th className="py-1 text-left">Rotation</th>{rots.map((n) => <th key={n} className={th}>{n}</th>)}</tr>
              </thead>
              <tbody>
                {(["so", "bp"] as const).map((k) => (
                  <tr key={k} className="border-t border-line">
                    <td className="py-1.5 font-semibold">{k === "so" ? "SO%" : "BP%"}</td>
                    {rots.map((n) => {
                      const s = r.team.byRot[n];
                      const won = s ? (k === "so" ? s.soWon : s.bpWon) : 0;
                      const att = s ? (k === "so" ? s.soAtt : s.bpAtt) : 0;
                      return <td key={n} className={td}>{att ? <>{pct(won, att)}<span className="block text-[11px] text-muted">{won}/{att}</span></> : "–"}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-xs text-muted">Rotation 1 = setter in P1. After each side-out the setter moves back one place, so the order runs 1, 6, 5, 4, 3, 2. SO% counts every rally received, including the other team&apos;s serve errors.</p>
          </div>

          <H2>Attackers</H2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted">
                <tr><th className="py-1 text-left">Player</th><th className={th}>Att</th><th className={th}>Share</th><th className={th}>Kill%</th><th className={th}>Eff</th><th className="py-1.5 pl-1.5 text-left font-semibold">Main shot</th></tr>
              </thead>
              <tbody>
                {attackers.map(({ j, p }) => {
                  const d = Object.entries(directions(shotsOf(j))).sort((a, b) => b[1] - a[1])[0];
                  const n = shotsOf(j).length;
                  return (
                    <tr key={j} className="border-t border-line">
                      <td className="py-1.5 font-semibold">{name(j)}</td>
                      <td className={td}>{p.attack.att}</td>
                      <td className={td}>{share(p.attack.att, attackers.reduce((a, x) => a + x.p.attack.att, 0))}%</td>
                      <td className={td}>{share(p.attack.kill, p.attack.att)}%</td>
                      <td className={td}>{dec(eff(p.attack))}</td>
                      <td className="py-1.5 pl-1.5 leading-tight">{n && d[1] ? <>{d[0]} <span className="text-muted">{share(d[1], n)}%</span></> : "–"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-3">
            <ShotChart shots={r.shots} color={team.color} tone="light" />
          </div>

          {Object.keys(r.setters).length > 0 && (
            <>
              <H2>Setter</H2>
              {Object.entries(r.setters).map(([j, s]) => {
                const tg = r.setterTargets[Number(j)];
                return (
                  <Card key={j} className="mb-3 break-inside-avoid">
                    <p className="mb-2 font-semibold">{name(Number(j))} · {s.total} sets</p>
                    <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">By role</p>
                    <DistBar label="Good pass" d={s.byPass.good} />
                    <DistBar label="Poor pass" d={s.byPass.poor} />
                    {Object.keys(s.late).length > 0 && <DistBar label="Score 20+" d={s.late} />}
                    <Legend items={Object.entries(ROLE_COLORS)} />
                    {tg && (
                      <>
                        <p className="mb-1 mt-3 text-xs font-bold uppercase tracking-wide text-muted">By hitter</p>
                        <DistBar label="Good pass" d={tg.good} colors={{}} prefix="#" />
                        <DistBar label="Poor pass" d={tg.poor} colors={{}} prefix="#" />
                        {Object.keys(tg.late).length > 0 && <DistBar label="Score 20+" d={tg.late} colors={{}} prefix="#" />}
                      </>
                    )}
                    <details className="mt-3 text-sm print:hidden">
                      <summary className="min-h-11 cursor-pointer py-2 font-semibold text-fz">By rotation</summary>
                      {rots.filter((n) => s.byRot[n]).map((n) => <DistBar key={n} label={`Rotation ${n}`} d={s.byRot[n]} />)}
                    </details>
                  </Card>
                );
              })}
            </>
          )}

          <H2>Serve and receive</H2>
          <div className="grid gap-4 sm:grid-cols-2 print:grid-cols-2">
            <div className="break-inside-avoid">
              <p className="mb-1 font-semibold">Where the serves land</p>
              <ZoneMap counts={serveZones(r.serves)} label="Share of serves landing in each zone" />
              <table className="mt-3 w-full text-sm">
                <thead className="text-xs text-muted"><tr><th className="py-1 text-left">Server</th><th className={th}>Serves</th><th className={th}>Aces</th><th className={th}>Errors</th></tr></thead>
                <tbody>
                  {servers.map(({ j, p }) => (
                    <tr key={j} className="border-t border-line"><td className="py-1.5 font-semibold">{name(j)}</td><td className={td}>{p.serve.att}</td><td className={td}>{p.serve.ace}</td><td className={td}>{p.serve.err}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="break-inside-avoid">
              <p className="mb-1 font-semibold">Passers</p>
              <table className="w-full text-sm">
                <thead className="text-xs text-muted"><tr><th className="py-1 text-left">Passer</th><th className={th}>Served</th><th className={th}>Rating</th><th className={th}>Errors</th></tr></thead>
                <tbody>
                  {passers.map(({ j, p }) => (
                    <tr key={j} className="border-t border-line">
                      <td className="py-1.5 font-semibold">{name(j)}</td>
                      <td className={td}>{share(p.receive.n, totalRecv)}%</td>
                      <td className={td}>{(p.receive.sum / p.receive.n).toFixed(2)}</td>
                      <td className={td}>{p.receive.err}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-1 text-xs text-muted">Rating on the 0–3 scale: # = 3, + = 2, ! = 1.5, − = 1, / = 0.5, error = 0.</p>
            </div>
          </div>
        </>
      )}

      <H2>Matches</H2>
      {matches.length ? (
        <ul className="space-y-2">
          {matches.map((m) => (
            <li key={m.id}>
              <Link href={`/matches/${m.id}`} className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-2 active:bg-bg">
                <span className="min-w-0 truncate">
                  <span className="font-semibold">vs {m.opponent}</span>
                  <span className="text-sm text-muted"> · {m.playedAt.toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
                </span>
                <span className="font-display text-xl font-bold tabular-nums">{m.sets}{m.status === "live" && <span className="ml-1 text-xs text-opp">LIVE</span>}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">No matches with {team.name} yet.</p>
      )}
    </>
  );
}
