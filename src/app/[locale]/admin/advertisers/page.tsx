'use client';
import React, { useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { getWorkshops } from '@/lib/database';
import { ADVERTISER_TYPE_LABEL_KO, type AdvertiserType } from '@/lib/ads';
import type { Workshop } from '@/types';
import AdminModal, { Field, FieldRow, FormSection } from '@/components/admin/AdminModal';

interface AdvertiserRow {
  id: string;
  name: string;
  type: AdvertiserType;
  contact: string | null;
  logo_url: string | null;
  status: 'active' | 'paused';
  workshop_id: string | null;
}

interface FormState {
  id: string | null;
  name: string;
  type: AdvertiserType;
  contact: string;
  logoUrl: string;
  status: 'active' | 'paused';
  workshopId: string;
}

const EMPTY: FormState = { id: null, name: '', type: 'partner_business', contact: '', logoUrl: '', status: 'active', workshopId: '' };

const TYPE_HINT: Record<AdvertiserType, string> = {
  workshop: '사이트에 등록된 공방이에요. 광고에 그 공방의 이름, 사진, 페이지를 써요.',
  partner_business: '공방이 아닌 제휴 업체예요. 광고 제목과 연결 주소를 직접 넣어요.',
  government: '정부·지자체예요. 광고 제목과 연결 주소를 직접 넣어요.',
  festival: '축제·행사 주최측이에요. 광고 제목과 연결 주소를 직접 넣어요.',
};

const MISSING_TABLE = '광고 테이블이 아직 없어요. scripts/ads.sql 을 Supabase SQL Editor 에서 실행해 주세요.';

export default function AdminAdvertisersPage() {
  const [rows, setRows] = useState<AdvertiserRow[]>([]);
  const [workshops, setWorkshops] = useState<Workshop[]>([]);
  const [tick, setTick] = useState(0);
  const [form, setForm] = useState<FormState | null>(null);
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!supabase || !isSupabaseConfigured) return;
    let cancelled = false;
    (async () => {
      const [{ data, error: queryError }, list] = await Promise.all([
        supabase!.from('advertisers').select('*').order('created_at', { ascending: false }),
        getWorkshops(),
      ]);
      if (cancelled) return;
      setWorkshops(list);
      if (queryError) {
        setError(/advertisers|schema cache|does not exist/i.test(queryError.message) ? MISSING_TABLE : `불러오지 못했어요: ${queryError.message}`);
      } else {
        setError('');
        setRows((data || []) as AdvertiserRow[]);
      }
    })();
    return () => { cancelled = true; };
  }, [tick]);

  const reload = () => setTick((n) => n + 1);

  const workshopName = (id: string | null) => {
    const w = workshops.find((x) => x.id === id);
    return w ? w.name.ko || w.name.en : '-';
  };

  const openForm = (next: FormState) => {
    setForm(next);
    setFormError('');
    setMessage('');
  };

  const startEdit = (row: AdvertiserRow) =>
    openForm({
      id: row.id,
      name: row.name,
      type: row.type,
      contact: row.contact || '',
      logoUrl: row.logo_url || '',
      status: row.status,
      workshopId: row.workshop_id || '',
    });

  const save = async () => {
    if (!form || !supabase) return;
    setFormError('');
    const name = form.name.trim();
    if (!name) return setFormError('광고주 이름을 입력해 주세요.');
    if (form.type === 'workshop' && !form.workshopId) return setFormError('공방 유형은 연결할 공방을 선택해야 해요.');
    if (form.logoUrl.trim() && !/^https:\/\//i.test(form.logoUrl.trim())) return setFormError('로고 주소는 https:// 로 시작해야 해요.');

    const payload = {
      name,
      type: form.type,
      contact: form.contact.trim() || null,
      logo_url: form.logoUrl.trim() || null,
      status: form.status,
      workshop_id: form.type === 'workshop' ? form.workshopId : null,
    };

    setSaving(true);
    const { error: saveError } = form.id
      ? await supabase.from('advertisers').update(payload).eq('id', form.id)
      : await supabase.from('advertisers').insert(payload);
    setSaving(false);

    if (saveError) {
      setFormError(`저장하지 못했어요: ${saveError.message}`);
      return;
    }
    setForm(null);
    setMessage('저장했어요.');
    reload();
  };

  const toggle = async (row: AdvertiserRow) => {
    if (!supabase) return;
    const next = row.status === 'active' ? 'paused' : 'active';
    const { error: updateError } = await supabase.from('advertisers').update({ status: next }).eq('id', row.id);
    setMessage(updateError ? `바꾸지 못했어요: ${updateError.message}` : next === 'paused' ? '광고주를 중지했어요. 이 광고주의 광고가 모두 안 보여요.' : '광고주를 다시 켰어요.');
    reload();
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>광고주 관리</h1>
          <p>광고를 내는 곳이에요. 연락처는 관리자에게만 보이고 사이트에는 나오지 않아요.</p>
        </div>
        <button className="btn btn-primary" onClick={() => openForm(EMPTY)}>광고주 추가</button>
      </div>

      {error && <div role="alert" style={{ color: 'var(--color-danger)', marginBottom: 'var(--space-4)' }}>{error}</div>}
      {message && <div role="status" style={{ marginBottom: 'var(--space-4)' }}>{message}</div>}

      <div className="table-wrapper">
        <table className="table">
          <thead>
            <tr><th>이름</th><th>유형</th><th>연결된 공방</th><th>연락처</th><th>상태</th><th>관리</th></tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--color-text-muted)' }}>등록된 광고주가 없어요.</td></tr>
            )}
            {rows.map((r) => (
              <tr key={r.id}>
                <td style={{ fontWeight: 600 }}>{r.name}</td>
                <td>{ADVERTISER_TYPE_LABEL_KO[r.type]}</td>
                <td>{r.type === 'workshop' ? workshopName(r.workshop_id) : '-'}</td>
                <td>{r.contact || '-'}</td>
                <td><span className={`badge ${r.status === 'active' ? 'badge-success' : 'badge-warning'}`}>{r.status === 'active' ? '사용' : '중지'}</span></td>
                <td style={{ display: 'flex', gap: 'var(--space-2)' }}>
                  <button className="btn btn-sm btn-secondary" onClick={() => startEdit(r)}>수정</button>
                  <button className="btn btn-sm btn-secondary" onClick={() => toggle(r)}>{r.status === 'active' ? '중지' : '다시 사용'}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {form && (
        <AdminModal
          title={form.id ? '광고주 수정' : '광고주 추가'}
          width={600}
          onClose={() => !saving && setForm(null)}
          footer={
            <>
              {formError && <span role="alert" style={{ marginRight: 'auto', color: 'var(--color-danger)', fontSize: '0.85rem', alignSelf: 'center' }}>{formError}</span>}
              <button className="btn btn-secondary" onClick={() => setForm(null)} disabled={saving}>닫기</button>
              <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? '저장 중...' : '저장'}</button>
            </>
          }
        >
          <FormSection title="기본 정보">
            <FieldRow>
              <Field label="이름">
                <input className="form-input" value={form.name} maxLength={100} placeholder="예: 루낭트 스튜디오" onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <Field label="유형" hint={TYPE_HINT[form.type]}>
                <select className="form-select" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as AdvertiserType })}>
                  {(Object.keys(ADVERTISER_TYPE_LABEL_KO) as AdvertiserType[]).map((t) => (
                    <option key={t} value={t}>{ADVERTISER_TYPE_LABEL_KO[t]}</option>
                  ))}
                </select>
              </Field>
            </FieldRow>

            {form.type === 'workshop' && (
              <Field label="연결할 공방" hint="광고에 이 공방의 이름, 사진, 페이지가 쓰여요. 사이트에 공개된 공방만 광고로 보여요.">
                <select className="form-select" value={form.workshopId} onChange={(e) => setForm({ ...form, workshopId: e.target.value })}>
                  <option value="">선택해 주세요</option>
                  {workshops.map((w) => (
                    <option key={w.id} value={w.id}>{w.name.ko || w.name.en}{w.isPrivate ? ' (비공개)' : ''}</option>
                  ))}
                </select>
              </Field>
            )}
          </FormSection>

          <FormSection title="연락처와 로고">
            <Field label="연락처" hint="관리자만 볼 수 있어요. 사이트에는 나오지 않아요.">
              <input className="form-input" value={form.contact} maxLength={200} placeholder="전화번호, 이메일 등" onChange={(e) => setForm({ ...form, contact: e.target.value })} />
            </Field>
            <Field label="로고 이미지 주소 (https)" hint="광고에 이미지가 없을 때 대신 쓰여요.">
              <input className="form-input" value={form.logoUrl} placeholder="https://" onChange={(e) => setForm({ ...form, logoUrl: e.target.value })} />
            </Field>
          </FormSection>

          <FormSection title="상태">
            <Field label="상태">
              <select className="form-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'active' | 'paused' })}>
                <option value="active">사용</option>
                <option value="paused">중지 (이 광고주의 광고가 모두 안 보여요)</option>
              </select>
            </Field>
          </FormSection>
        </AdminModal>
      )}
    </div>
  );
}
