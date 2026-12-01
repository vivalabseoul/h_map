'use client';
import React, { useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';

interface TypeCount { type: string; count: number }
interface DayCount { day: string; type: string; count: number }
interface DirectionCount { from_kind: string; to_kind: string; count: number }
interface PairCount {
  from_kind: string; from_id: string; from_name: string | null;
  to_kind: string; to_id: string; to_name: string | null;
  count: number;
}
interface Stats {
  by_type: TypeCount[];
  by_day: DayCount[];
  by_direction: DirectionCount[];
  top_pairs: PairCount[];
}

const KIND_LABEL: Record<string, string> = { workshop: '공방', event: '축제·행사' };
const TYPE_LABEL: Record<string, string> = {
  nearby_click: '근처 추천 클릭',
  course_map_open: '코스 지도 열람',
  course_map_directions: '길찾기 클릭',
};

const isoDay = (d: Date) => new Date(d.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const daysAgo = (n: number) => isoDay(new Date(Date.now() - n * 86400000));

export default function AdminConnectionsPage() {
  const [from, setFrom] = useState(daysAgo(6));
  const [to, setTo] = useState(daysAgo(0));
  const [tick, setTick] = useState(0);
  const [result, setResult] = useState<{ key: string; stats: Stats | null; error: string } | null>(null);
  const [notice, setNotice] = useState('');

  const key = `${from}|${to}|${tick}`;

  useEffect(() => {
    if (!supabase || !isSupabaseConfigured) return;
    let cancelled = false;
    supabase.rpc('connection_stats', { p_from: from, p_to: to }).then(({ data, error: rpcError }) => {
      if (cancelled) return;
      if (rpcError) {
        setResult({
          key,
          stats: null,
          error: /connection_stats|schema cache|does not exist/i.test(rpcError.message)
            ? '통계 함수가 아직 없어요. scripts/connections.sql 을 Supabase SQL Editor 에서 실행해 주세요.'
            : `불러오지 못했어요: ${rpcError.message}`,
        });
      } else {
        setResult({ key, stats: data as Stats, error: '' });
      }
    });
    return () => { cancelled = true; };
  }, [from, to, key]);

  // Still waiting for the request that belongs to the current dates
  const loading = result?.key !== key;
  const stats = result && result.key === key ? result.stats : null;
  const error = result && result.key === key ? result.error : '';
  const load = () => setTick((n) => n + 1);

  const total = (type: string) => stats?.by_type.find((t) => t.type === type)?.count ?? 0;
  const dir = (fromKind: string, toKind: string) =>
    stats?.by_direction.find((d) => d.from_kind === fromKind && d.to_kind === toKind)?.count ?? 0;
  const opens = total('course_map_open');
  const directions = total('course_map_directions');

  const purge = async () => {
    if (!supabase) return;
    if (!confirm('90일이 지난 연결 기록을 삭제할까요? 되돌릴 수 없어요.')) return;
    const { data, error: rpcError } = await supabase.rpc('purge_connection_events', { p_days: 90 });
    setNotice(rpcError ? `삭제하지 못했어요: ${rpcError.message}` : `${data}건을 삭제했어요.`);
    load();
  };

  const days = Array.from(new Set((stats?.by_day ?? []).map((d) => d.day))).sort();
  const dayCount = (day: string, type: string) => stats?.by_day.find((d) => d.day === day && d.type === type)?.count ?? 0;

  const cardStyle: React.CSSProperties = {
    background: 'var(--color-surface)', padding: 'var(--space-4)', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-sm)',
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>연결 통계</h1>
          <p>축제와 공방 사이의 이동, 지도 코스 이용 횟수예요. 개인 정보는 저장하지 않고 장소와 언어만 세요.</p>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
        <input type="date" className="form-input" value={from} max={to} onChange={(e) => setFrom(e.target.value)} style={{ width: 'auto' }} />
        <span>~</span>
        <input type="date" className="form-input" value={to} min={from} onChange={(e) => setTo(e.target.value)} style={{ width: 'auto' }} />
        <button className="btn btn-sm btn-secondary" onClick={() => { setFrom(daysAgo(6)); setTo(daysAgo(0)); }}>최근 7일</button>
        <button className="btn btn-sm btn-secondary" onClick={() => { setFrom(daysAgo(29)); setTo(daysAgo(0)); }}>최근 30일</button>
        <button className="btn btn-sm btn-primary" onClick={load} disabled={loading}>{loading ? '불러오는 중...' : '새로고침'}</button>
      </div>

      {error && (
        <div role="alert" style={{ ...cardStyle, color: 'var(--color-danger)', marginBottom: 'var(--space-4)' }}>{error}</div>
      )}

      {stats && (
        <>
          <div className="stats-grid">
            {[
              { label: '축제 → 공방 이동', value: dir('event', 'workshop') },
              { label: '공방 → 축제 이동', value: dir('workshop', 'event') },
              { label: '코스 지도 열람', value: opens },
              { label: '길찾기 클릭', value: directions },
              { label: '열람 대비 길찾기', value: opens > 0 ? `${Math.round((directions / opens) * 100)}%` : '-' },
            ].map((c) => (
              <div className="stat-card" key={c.label}>
                <div>
                  <div className="stat-value">{c.value}</div>
                  <div className="stat-label">{c.label}</div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ ...cardStyle, marginTop: 'var(--space-6)' }}>
            <h2 style={{ fontSize: '1.05rem', marginBottom: 'var(--space-3)' }}>일별 추이</h2>
            {days.length === 0 ? (
              <p style={{ color: 'var(--color-text-muted)' }}>이 기간에 기록이 없어요.</p>
            ) : (
              <div className="table-wrapper">
                <table className="table">
                  <thead>
                    <tr>
                      <th>날짜</th>
                      {Object.values(TYPE_LABEL).map((l) => <th key={l} style={{ textAlign: 'right' }}>{l}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {days.map((day) => (
                      <tr key={day}>
                        <td>{day}</td>
                        {Object.keys(TYPE_LABEL).map((type) => (
                          <td key={type} style={{ textAlign: 'right' }}>{dayCount(day, type)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div style={{ ...cardStyle, marginTop: 'var(--space-6)' }}>
            <h2 style={{ fontSize: '1.05rem', marginBottom: 'var(--space-3)' }}>가장 많이 이어진 곳 (상위 20)</h2>
            {stats.top_pairs.length === 0 ? (
              <p style={{ color: 'var(--color-text-muted)' }}>이 기간에 이동 기록이 없어요.</p>
            ) : (
              <div className="table-wrapper">
                <table className="table">
                  <thead>
                    <tr><th>출발</th><th>도착</th><th style={{ textAlign: 'right' }}>횟수</th></tr>
                  </thead>
                  <tbody>
                    {stats.top_pairs.map((p) => (
                      <tr key={`${p.from_id}-${p.to_id}`}>
                        <td>{p.from_name || p.from_id} <small style={{ color: 'var(--color-text-muted)' }}>({KIND_LABEL[p.from_kind] || p.from_kind})</small></td>
                        <td>{p.to_name || p.to_id} <small style={{ color: 'var(--color-text-muted)' }}>({KIND_LABEL[p.to_kind] || p.to_kind})</small></td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{p.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <div style={{ marginTop: 'var(--space-6)', display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
        <button className="btn btn-sm btn-danger" onClick={purge}>90일 지난 기록 삭제</button>
        <span style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
          기록은 자동으로 지워지지 않아요. 가끔 눌러서 정리해 주세요.
        </span>
        {notice && <span role="status">{notice}</span>}
      </div>
    </div>
  );
}
