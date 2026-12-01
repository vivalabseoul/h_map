'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { getWorkshops } from '@/lib/database';
import { KOREA_REGIONS } from '@/lib/koreaRegions';
import {
  AD_SLOTS,
  AD_SLOT_LABEL_KO,
  adLiveState,
  formatCtr,
  kstDayEnd,
  kstDayStart,
  resolveAd,
  safeAdHref,
  slotsForAudience,
  toKstDay,
  type AdAudience,
  type AdItem,
  type AdLiveState,
  type AdSlotKey,
  type AdvertiserType,
} from '@/lib/ads';
import type { Locale, Workshop } from '@/types';
import AdminModal, { Field, FieldRow, FormSection } from '@/components/admin/AdminModal';
import AdSlotMock from '@/components/admin/AdSlotMock';

interface AdRow {
  id: string;
  advertiser_id: string;
  target_audience: AdAudience;
  slot_key: AdSlotKey;
  target_region: string | null;
  starts_at: string;
  ends_at: string;
  status: 'active' | 'paused';
  priority: number;
  headline: Partial<Record<Locale, string>>;
  body: Partial<Record<Locale, string>>;
  image_url: string | null;
  link_url: string | null;
}

interface AdvertiserLite { id: string; name: string; type: AdvertiserType; status: string; workshop_id: string | null }
interface AdStatRow { ad_id: string; impressions: number; clicks: number }

interface FormState {
  id: string | null;
  advertiserId: string;
  audience: AdAudience;
  slotKey: AdSlotKey;
  region: string;
  startDay: string;
  endDay: string;
  priority: number;
  status: 'active' | 'paused';
  headline: Record<Locale, string>;
  body: Record<Locale, string>;
  imageUrl: string;
  linkUrl: string;
}

const LOCALES: Locale[] = ['ko', 'en', 'ja', 'zh'];
const LOCALE_LABEL: Record<Locale, string> = { ko: '한국어', en: 'English', ja: '日本語', zh: '中文' };
const STATE_LABEL: Record<AdLiveState, { text: string; badge: string }> = {
  live: { text: '노출 중', badge: 'badge-success' },
  scheduled: { text: '예약됨', badge: 'badge-warning' },
  ended: { text: '종료', badge: 'badge-danger' },
  paused: { text: '중지', badge: 'badge-warning' },
};
const MISSING_TABLE = '광고 테이블이 아직 없어요. scripts/ads.sql 을 Supabase SQL Editor 에서 실행해 주세요.';

const today = () => toKstDay(new Date().toISOString());
const plusDays = (n: number) => toKstDay(new Date(Date.now() + n * 86_400_000).toISOString());
const emptyTexts = (): Record<Locale, string> => ({ ko: '', en: '', ja: '', zh: '' });
const newForm = (): FormState => ({
  id: null,
  advertiserId: '',
  audience: 'consumer',
  slotKey: slotsForAudience('consumer')[0],
  region: '',
  startDay: today(),
  endDay: plusDays(30),
  priority: 0,
  status: 'active',
  headline: emptyTexts(),
  body: emptyTexts(),
  imageUrl: '',
  linkUrl: '',
});

const compact = (texts: Record<Locale, string>): Partial<Record<Locale, string>> =>
  Object.fromEntries(Object.entries(texts).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));

const radioStyle = (selected: boolean): React.CSSProperties => ({
  flex: '1 1 220px',
  display: 'flex',
  gap: '8px',
  alignItems: 'flex-start',
  padding: 'var(--space-3)',
  border: `1.5px solid ${selected ? 'var(--color-accent)' : 'var(--color-border)'}`,
  background: selected ? 'var(--color-accent-light)' : 'var(--color-surface)',
  borderRadius: 'var(--radius-md)',
  cursor: 'pointer',
});

export default function AdminAdsPage() {
  const [ads, setAds] = useState<AdRow[]>([]);
  const [advertisers, setAdvertisers] = useState<AdvertiserLite[]>([]);
  const [workshops, setWorkshops] = useState<Workshop[]>([]);
  const [stats, setStats] = useState<Record<string, AdStatRow>>({});
  const [from, setFrom] = useState(plusDays(-6));
  const [to, setTo] = useState(today());
  const [tick, setTick] = useState(0);
  const [form, setForm] = useState<FormState | null>(null);
  const [tab, setTab] = useState<Locale>('ko');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!supabase || !isSupabaseConfigured) return;
    let cancelled = false;
    (async () => {
      const [adRes, advRes, statRes, studios] = await Promise.all([
        supabase!.from('ads').select('*').order('created_at', { ascending: false }),
        supabase!.from('advertisers').select('id, name, type, status, workshop_id').order('name'),
        supabase!.rpc('ad_stats', { p_from: from, p_to: to }),
        getWorkshops(),
      ]);
      if (cancelled) return;
      setWorkshops(studios);
      const failure = adRes.error || advRes.error;
      if (failure) {
        setError(/ads|advertisers|schema cache|does not exist/i.test(failure.message) ? MISSING_TABLE : `불러오지 못했어요: ${failure.message}`);
        return;
      }
      setError('');
      setAds((adRes.data || []) as AdRow[]);
      setAdvertisers((advRes.data || []) as AdvertiserLite[]);
      const byAd = (statRes.data as { by_ad?: AdStatRow[] } | null)?.by_ad || [];
      setStats(Object.fromEntries(byAd.map((s) => [s.ad_id, s])));
    })();
    return () => { cancelled = true; };
  }, [from, to, tick]);

  const reload = () => setTick((n) => n + 1);
  const advertiserOf = (id: string) => advertisers.find((a) => a.id === id);
  const slotOptions = useMemo(() => (form ? slotsForAudience(form.audience) : []), [form]);

  const openForm = (next: FormState) => {
    setForm(next);
    setTab('ko');
    setFormError('');
    setMessage('');
  };

  const startEdit = (ad: AdRow) =>
    openForm({
      id: ad.id,
      advertiserId: ad.advertiser_id,
      audience: ad.target_audience,
      slotKey: ad.slot_key,
      region: ad.target_region || '',
      startDay: toKstDay(ad.starts_at),
      endDay: toKstDay(ad.ends_at),
      priority: ad.priority,
      status: ad.status,
      headline: { ...emptyTexts(), ...ad.headline },
      body: { ...emptyTexts(), ...ad.body },
      imageUrl: ad.image_url || '',
      linkUrl: ad.link_url || '',
    });

  // What the ad would look like on the site, in the language of the open tab
  const preview = useMemo(() => {
    if (!form) return null;
    const advertiser = advertisers.find((a) => a.id === form.advertiserId);
    const studio = advertiser?.workshop_id ? workshops.find((w) => w.id === advertiser.workshop_id) : undefined;
    const item: AdItem = {
      id: 'preview',
      slotKey: form.slotKey,
      audience: form.audience,
      headline: compact(form.headline),
      body: compact(form.body),
      imageUrl: form.imageUrl.trim() || null,
      linkUrl: form.linkUrl.trim() || null,
      advertiserName: advertiser?.name || '광고주를 선택해 주세요',
      advertiserType: advertiser?.type || 'partner_business',
      workshopId: studio?.id,
      workshopSlug: studio?.slug,
      workshopName: studio?.name,
      workshopImage: studio?.images?.[0],
    };
    return resolveAd(item, tab);
  }, [form, advertisers, workshops, tab]);

  const selectedAdvertiser = form ? advertisers.find((a) => a.id === form.advertiserId) : undefined;
  const sampleAd = {
    id: 'sample',
    title: '겨울 한정 캔들 만들기 체험',
    body: '따뜻한 겨울 저녁, 나만의 향을 담아 보세요.',
    href: null,
    external: false,
    advertiserName: selectedAdvertiser?.name || '광고주 이름',
    advertiserType: selectedAdvertiser?.type || ('partner_business' as AdvertiserType),
  };

  const save = async () => {
    if (!form || !supabase) return;
    setFormError('');
    const advertiser = advertiserOf(form.advertiserId);
    if (!advertiser) return setFormError('광고주를 선택해 주세요.');
    if (AD_SLOTS[form.slotKey].audience !== form.audience) return setFormError('이 슬롯은 선택한 대상에 쓸 수 없어요.');
    if (!form.startDay || !form.endDay) return setFormError('시작일과 종료일을 입력해 주세요.');
    if (form.endDay < form.startDay) return setFormError('종료일이 시작일보다 빠를 수 없어요.');
    if (advertiser.type !== 'workshop' && !form.headline.ko.trim()) {
      setTab('ko');
      return setFormError('공방이 아닌 광고주는 한국어 제목이 필요해요.');
    }
    if (form.imageUrl.trim() && !/^https:\/\//i.test(form.imageUrl.trim())) return setFormError('이미지 주소는 https:// 로 시작해야 해요.');
    if (form.linkUrl.trim() && !safeAdHref(form.linkUrl)) return setFormError('연결 주소는 /로 시작하는 사이트 경로이거나 http(s) 주소여야 해요.');
    if (advertiser.type !== 'workshop' && !form.linkUrl.trim()) {
      if (!confirm('연결 주소가 없으면 광고를 눌러도 이동하지 않아요. 그래도 저장할까요?')) return;
    }

    const payload = {
      advertiser_id: form.advertiserId,
      target_audience: form.audience,
      slot_key: form.slotKey,
      target_region: form.region || null,
      starts_at: kstDayStart(form.startDay),
      ends_at: kstDayEnd(form.endDay),
      status: form.status,
      priority: Math.max(-100, Math.min(100, Math.round(form.priority) || 0)),
      headline: compact(form.headline),
      body: compact(form.body),
      image_url: form.imageUrl.trim() || null,
      link_url: form.linkUrl.trim() || null,
    };

    setSaving(true);
    const { error: saveError } = form.id
      ? await supabase.from('ads').update(payload).eq('id', form.id)
      : await supabase.from('ads').insert(payload);
    setSaving(false);

    if (saveError) {
      setFormError(`저장하지 못했어요: ${saveError.message}`);
      return;
    }
    setForm(null);
    setMessage('저장했어요.');
    reload();
  };

  const setStatus = async (ad: AdRow, status: 'active' | 'paused') => {
    if (!supabase) return;
    const { error: updateError } = await supabase.from('ads').update({ status }).eq('id', ad.id);
    setMessage(updateError ? `바꾸지 못했어요: ${updateError.message}` : status === 'paused' ? '광고를 중지했어요.' : '광고를 다시 켰어요.');
    reload();
  };

  const endNow = async (ad: AdRow) => {
    if (!supabase || !confirm('지금 바로 이 광고를 종료할까요? (기록은 남아요)')) return;
    const { error: updateError } = await supabase.from('ads').update({ ends_at: new Date().toISOString() }).eq('id', ad.id);
    setMessage(updateError ? `종료하지 못했어요: ${updateError.message}` : '광고를 종료했어요.');
    reload();
  };

  const purge = async () => {
    if (!supabase || !confirm('90일이 지난 노출·클릭 기록을 삭제할까요? 되돌릴 수 없어요.')) return;
    const { data, error: rpcError } = await supabase.rpc('purge_ad_events', { p_days: 90 });
    setMessage(rpcError ? `삭제하지 못했어요: ${rpcError.message}` : `${data}건을 삭제했어요.`);
    reload();
  };

  const setText = (kind: 'headline' | 'body', locale: Locale, value: string) =>
    setForm((f) => (f ? { ...f, [kind]: { ...f[kind], [locale]: value } } : f));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>광고 관리</h1>
          <p>모든 광고에는 사이트에서 &ldquo;추천&rdquo; 표시가 자동으로 붙어요. 광고가 없는 자리는 아무것도 보이지 않아요.</p>
        </div>
        <button className="btn btn-primary" onClick={() => openForm(newForm())}>광고 추가</button>
      </div>

      {error && <div role="alert" style={{ color: 'var(--color-danger)', marginBottom: 'var(--space-4)' }}>{error}</div>}
      {message && <div role="status" style={{ marginBottom: 'var(--space-4)' }}>{message}</div>}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
        <span>노출·클릭 기간</span>
        <input type="date" className="form-input" value={from} max={to} onChange={(e) => setFrom(e.target.value)} style={{ width: 'auto' }} />
        <span>~</span>
        <input type="date" className="form-input" value={to} min={from} onChange={(e) => setTo(e.target.value)} style={{ width: 'auto' }} />
        <button className="btn btn-sm btn-secondary" onClick={() => { setFrom(plusDays(-6)); setTo(today()); }}>최근 7일</button>
        <button className="btn btn-sm btn-secondary" onClick={() => { setFrom(plusDays(-29)); setTo(today()); }}>최근 30일</button>
      </div>

      <div className="table-wrapper">
        <table className="table">
          <thead>
            <tr>
              <th>광고주</th><th>대상 / 위치</th><th>지역</th><th>기간</th><th>우선순위</th><th>상태</th>
              <th style={{ textAlign: 'right' }}>노출</th><th style={{ textAlign: 'right' }}>클릭</th><th style={{ textAlign: 'right' }}>CTR</th><th>관리</th>
            </tr>
          </thead>
          <tbody>
            {ads.length === 0 && (
              <tr><td colSpan={10} style={{ textAlign: 'center', color: 'var(--color-text-muted)' }}>등록된 광고가 없어요. 광고가 없어도 사이트는 정상으로 보여요.</td></tr>
            )}
            {ads.map((ad) => {
              const advertiser = advertiserOf(ad.advertiser_id);
              const live = adLiveState({ status: ad.status, startsAt: ad.starts_at, endsAt: ad.ends_at }, advertiser?.status || 'active');
              const stat = stats[ad.id] || { ad_id: ad.id, impressions: 0, clicks: 0 };
              return (
                <tr key={ad.id}>
                  <td style={{ fontWeight: 600 }}>{advertiser?.name || '-'}</td>
                  <td>
                    <div>{ad.target_audience === 'consumer' ? '체험 사용자' : '공방 사장님'}</div>
                    <small style={{ color: 'var(--color-text-muted)' }}>{AD_SLOT_LABEL_KO[ad.slot_key] || ad.slot_key}</small>
                  </td>
                  <td>{ad.target_region || '전국'}</td>
                  <td>{toKstDay(ad.starts_at)} ~ {toKstDay(ad.ends_at)}</td>
                  <td>{ad.priority}</td>
                  <td><span className={`badge ${STATE_LABEL[live].badge}`}>{STATE_LABEL[live].text}</span></td>
                  <td style={{ textAlign: 'right' }}>{stat.impressions}</td>
                  <td style={{ textAlign: 'right' }}>{stat.clicks}</td>
                  <td style={{ textAlign: 'right' }}>{formatCtr(stat.impressions, stat.clicks)}</td>
                  <td style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                    <button className="btn btn-sm btn-secondary" onClick={() => startEdit(ad)}>수정</button>
                    {ad.status === 'active'
                      ? <button className="btn btn-sm btn-secondary" onClick={() => setStatus(ad, 'paused')}>중지</button>
                      : <button className="btn btn-sm btn-secondary" onClick={() => setStatus(ad, 'active')}>재개</button>}
                    {live !== 'ended' && <button className="btn btn-sm btn-danger" onClick={() => endNow(ad)}>종료</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: 'var(--space-6)', display: 'flex', gap: 'var(--space-3)', alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="btn btn-sm btn-danger" onClick={purge}>90일 지난 노출·클릭 기록 삭제</button>
        <span style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
          노출과 클릭은 개인 정보 없이 광고, 언어, 페이지 경로만 기록해요. 자동으로 지워지지 않으니 가끔 정리해 주세요.
        </span>
      </div>

      {form && (
        <AdminModal
          title={form.id ? '광고 수정' : '광고 추가'}
          onClose={() => !saving && setForm(null)}
          footer={
            <>
              {formError && <span role="alert" style={{ marginRight: 'auto', color: 'var(--color-danger)', fontSize: '0.85rem', alignSelf: 'center' }}>{formError}</span>}
              <button className="btn btn-secondary" onClick={() => setForm(null)} disabled={saving}>닫기</button>
              <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? '저장 중...' : '저장'}</button>
            </>
          }
        >
          <FormSection title="1. 누구에게, 어디에 보여줄까요" hint="광고주와 노출 위치를 고르세요.">
            <Field label="광고주">
              <select className="form-select" value={form.advertiserId} onChange={(e) => setForm({ ...form, advertiserId: e.target.value })}>
                <option value="">선택해 주세요</option>
                {advertisers.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}{a.status !== 'active' ? ' (중지)' : ''}</option>
                ))}
              </select>
            </Field>

            <div role="radiogroup" aria-label="보여줄 대상" style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
              {([
                ['consumer', '체험 사용자', '클래스와 축제를 찾는 방문자에게 보여요.'],
                ['workshop_owner', '공방 사장님', '강사·관리자 계정의 관리 화면에만 보여요.'],
              ] as [AdAudience, string, string][]).map(([value, title, desc]) => (
                <label key={value} style={radioStyle(form.audience === value)}>
                  <input
                    type="radio"
                    name="audience"
                    checked={form.audience === value}
                    onChange={() => setForm({ ...form, audience: value, slotKey: slotsForAudience(value)[0] })}
                    style={{ marginTop: 3 }}
                  />
                  <span><strong>{title}</strong><br /><small style={{ color: 'var(--color-text-muted)' }}>{desc}</small></span>
                </label>
              ))}
            </div>

            <FieldRow>
              <Field label="노출 위치 (슬롯)">
                <select className="form-select" value={form.slotKey} onChange={(e) => setForm({ ...form, slotKey: e.target.value as AdSlotKey })}>
                  {slotOptions.map((k) => <option key={k} value={k}>{AD_SLOT_LABEL_KO[k]}</option>)}
                </select>
              </Field>
              <Field label="지역" hint="비우면 전국에 보여요.">
                <select className="form-select" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })}>
                  <option value="">전국</option>
                  {KOREA_REGIONS.map((r) => <option key={r.key} value={r.key}>{r.label.ko}</option>)}
                </select>
              </Field>
            </FieldRow>
          </FormSection>

          <FormSection title="2. 언제까지 보여줄까요">
            <FieldRow>
              <Field label="시작일">
                <input type="date" className="form-input" value={form.startDay} onChange={(e) => setForm({ ...form, startDay: e.target.value })} />
              </Field>
              <Field label="종료일" hint="이 날 끝까지 보여요.">
                <input type="date" className="form-input" value={form.endDay} min={form.startDay} onChange={(e) => setForm({ ...form, endDay: e.target.value })} />
              </Field>
              <Field label="우선순위" hint="높을수록 먼저 보여요 (-100 ~ 100).">
                <input type="number" className="form-input" min={-100} max={100} value={form.priority} onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })} />
              </Field>
            </FieldRow>
          </FormSection>

          <FormSection title="3. 광고 내용" hint="비어 있는 언어는 한국어로 보여요. 공방 광고주는 비워 두면 그 공방의 이름과 사진을 써요.">
            <div role="tablist" style={{ display: 'flex', gap: 'var(--space-1)', borderBottom: '1px solid var(--color-border)' }}>
              {LOCALES.map((l) => {
                const filled = Boolean(form.headline[l].trim() || form.body[l].trim());
                return (
                  <button
                    key={l}
                    type="button"
                    role="tab"
                    aria-selected={tab === l}
                    onClick={() => setTab(l)}
                    style={{
                      padding: 'var(--space-2) var(--space-4)',
                      background: 'none',
                      border: 'none',
                      borderBottom: tab === l ? '2px solid var(--color-accent)' : '2px solid transparent',
                      color: tab === l ? 'var(--color-accent)' : 'var(--color-text-secondary)',
                      fontWeight: tab === l ? 600 : 400,
                      cursor: 'pointer',
                    }}
                  >
                    {LOCALE_LABEL[l]}{filled ? ' •' : ''}
                  </button>
                );
              })}
            </div>
            <Field label={`제목 (${LOCALE_LABEL[tab]})`}>
              <input className="form-input" value={form.headline[tab]} maxLength={80} placeholder="예: 겨울 한정 캔들 만들기 체험" onChange={(e) => setText('headline', tab, e.target.value)} />
            </Field>
            <Field label={`설명 (${LOCALE_LABEL[tab]}, 선택)`}>
              <textarea className="form-input form-textarea" rows={3} value={form.body[tab]} maxLength={200} placeholder="한두 줄로 짧게 적어 주세요." onChange={(e) => setText('body', tab, e.target.value)} />
            </Field>
          </FormSection>

          <FormSection title="4. 이미지와 연결 주소">
            <Field label="이미지 주소 (https)" hint="비우면 공방 또는 광고주 로고 이미지를 써요.">
              <input className="form-input" value={form.imageUrl} placeholder="https://" onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} />
            </Field>
            <Field label="연결 주소" hint="/ko/... 형태의 사이트 경로나 https 주소예요. 공방 광고주는 비우면 그 공방 페이지로 가요.">
              <input className="form-input" value={form.linkUrl} placeholder="https:// 또는 /ko/..." onChange={(e) => setForm({ ...form, linkUrl: e.target.value })} />
            </Field>
          </FormSection>

          <FormSection
            title="5. 이 자리에서는 이렇게 보여요"
            hint={`선택한 위치(${AD_SLOT_LABEL_KO[form.slotKey]})의 화면이에요. 점선이 광고가 들어가는 자리예요. 광고에는 자동으로 “추천” 표시가 붙어요. 아래 내용은 ${LOCALE_LABEL[tab]} 기준이에요.`}
          >
            <AdSlotMock
              slotKey={form.slotKey}
              ad={preview ?? sampleAd}
              advertiserType={advertisers.find((x) => x.id === form.advertiserId)?.type || 'partner_business'}
              isSample={!preview}
            />
          </FormSection>

          <FormSection title="6. 상태">
            <Field label="상태">
              <select className="form-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'active' | 'paused' })}>
                <option value="active">사용 (기간이 되면 보여요)</option>
                <option value="paused">중지 (보여주지 않아요)</option>
              </select>
            </Field>
          </FormSection>
        </AdminModal>
      )}
    </div>
  );
}
