'use client';
import React, { useEffect, useState } from 'react';
import { Mail, Search } from 'lucide-react';
import { getInquiries, updateInquiryReply } from '@/lib/database';
import { buildReplyMailto } from '@/lib/inquiryReply';
import type { Inquiry } from '@/types';

const PER_PAGE = 10;

export default function AdminInquiriesPage() {
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    getInquiries().then(setInquiries);
  }, []);

  const handleReplySubmit = async (id: string) => {
    if (!replyText.trim()) return;
    try {
      await updateInquiryReply(id, replyText);
      setInquiries(prev => prev.map(inq => inq.id === id ? { ...inq, status: 'resolved', reply: replyText } : inq));
      setSelectedId(null);
      setReplyText('');
    } catch (err) {
      console.error(err);
      alert('답변 등록에 실패했습니다.');
    }
  };

  const categoryLabel = (cat: string) => {
    const map: Record<string, string> = {
      booking: '강의예약',
      creation: '강의개설',
      registration: '회원가입',
      studio: '공방관련',
      claim: '공방 인수 신청',
      workshop_request: '클래스 요청',
      other: '기타'
    };
    return map[cat] || cat;
  };

  const filteredInquiries = inquiries.filter(inq => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const titleMatch = (inq.title || '').toLowerCase().includes(q);
    const contentMatch = (inq.content || '').toLowerCase().includes(q);
    const userMatch = (inq.userName || '').toLowerCase().includes(q) || (inq.userEmail || '').toLowerCase().includes(q);
    const categoryMatch = categoryLabel(inq.category).toLowerCase().includes(q);
    return titleMatch || contentMatch || userMatch || categoryMatch;
  });

  const totalPages = Math.max(1, Math.ceil(filteredInquiries.length / PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filteredInquiries.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE);
  const goTo = (next: number) => {
    setPage(next);
    // the opened row and its half-written reply belong to the page being left
    setSelectedId(null);
    setReplyText('');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>문의 관리 (Inquiries)</h1>
          <p>{filteredInquiries.length} inquiries found</p>
        </div>
      </div>

      <p style={{ margin: '0 0 var(--space-4)', padding: '10px 14px', borderRadius: 'var(--radius-md)', background: 'var(--color-bg-alt)', color: 'var(--color-text-secondary)', fontSize: '0.9rem' }}>
        답변은 고객에게 자동 발송되지 않음. 이메일로 답장 후 &apos;처리완료&apos;로 바꿀 것.
      </p>

      <div style={{ display: 'flex', gap: 'var(--space-3)', marginBottom: 'var(--space-6)', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '200px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
          <input
            type="text" className="form-input"
            style={{ paddingLeft: '36px', width: '100%' }}
            placeholder="Search by title, content, author..."
            value={searchQuery} onChange={(e) => { setSearchQuery(e.target.value); goTo(1); }}
          />
        </div>
      </div>

      <div className="table-wrapper">
        <table className="table">
          <thead>
            <tr>
              <th>카테고리</th>
              <th>제목</th>
              <th>작성자 (이메일)</th>
              <th>작성일</th>
              <th>상태</th>
              <th>관리</th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map((inq) => (
              <React.Fragment key={inq.id}>
                <tr>
                  <td><span className="badge badge-info">{categoryLabel(inq.category)}</span></td>
                  <td style={{ fontWeight: 500 }}>{inq.title}</td>
                  <td>{inq.userName} ({inq.userEmail})</td>
                  <td>{new Date(inq.createdAt).toLocaleDateString()}</td>
                  <td>
                    <span className={`badge ${inq.status === 'resolved' ? 'badge-success' : 'badge-warning'}`}>
                      {inq.status === 'resolved' ? '답변완료' : '대기중'}
                    </span>
                  </td>
                  <td>
                    <button 
                      className="btn btn-sm btn-secondary"
                      onClick={() => {
                        setSelectedId(selectedId === inq.id ? null : inq.id);
                        setReplyText(inq.reply || '');
                      }}
                    >
                      {selectedId === inq.id ? '닫기' : '내용 보기'}
                    </button>
                  </td>
                </tr>
                {selectedId === inq.id && (
                  <tr>
                    <td colSpan={6} style={{ background: 'var(--color-bg-alt)', padding: 'var(--space-4)' }}>
                      <div style={{ background: 'var(--color-surface)', padding: 'var(--space-4)', borderRadius: 'var(--radius-md)' }}>
                        <div style={{ marginBottom: 'var(--space-4)' }}>
                          <strong>문의 내용:</strong>
                          <p style={{ marginTop: 'var(--space-2)', whiteSpace: 'pre-wrap', color: 'var(--color-text-secondary)' }}>
                            {inq.content}
                          </p>
                        </div>
                        <hr className="divider" />
                        {(() => {
                          const mailto = buildReplyMailto({ email: inq.userEmail, title: inq.title, category: inq.category, content: inq.content, userName: inq.userName });
                          return mailto ? (
                            <a href={mailto} className="btn btn-secondary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', marginBottom: 'var(--space-3)' }}>
                              <Mail size={14} /> 이메일로 답장
                            </a>
                          ) : (
                            <button className="btn btn-secondary btn-sm" disabled title="고객 이메일이 없거나 형식이 올바르지 않아요" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', marginBottom: 'var(--space-3)' }}>
                              <Mail size={14} /> 이메일로 답장
                            </button>
                          );
                        })()}
                        <div>
                          <strong>답변 작성:</strong>
                          {inq.status === 'resolved' ? (
                            <p style={{ marginTop: 'var(--space-2)', whiteSpace: 'pre-wrap', color: 'var(--color-success)' }}>
                              {inq.reply}
                            </p>
                          ) : (
                            <div style={{ marginTop: 'var(--space-2)' }}>
                              <textarea 
                                className="form-input form-textarea" 
                                style={{ width: '100%', minHeight: '100px', marginBottom: 'var(--space-2)' }}
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="답변 내용을 입력하세요..."
                              />
                              <button 
                                className="btn btn-primary" 
                                onClick={() => handleReplySubmit(inq.id)}
                              >
                                답변 등록
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
            {filteredInquiries.length === 0 && (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: 'var(--space-8)' }}>
                  검색 결과가 없습니다.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <nav aria-label="페이지 이동" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 'var(--space-3)', marginTop: 'var(--space-4)' }}>
          <button type="button" className="btn btn-sm btn-secondary" disabled={currentPage === 1} onClick={() => goTo(currentPage - 1)}>
            이전
          </button>
          <span style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>
            {currentPage} / {totalPages} 페이지
          </span>
          <button type="button" className="btn btn-sm btn-secondary" disabled={currentPage === totalPages} onClick={() => goTo(currentPage + 1)}>
            다음
          </button>
        </nav>
      )}
    </div>
  );
}
