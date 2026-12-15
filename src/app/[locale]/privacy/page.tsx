import React from 'react';
import SubPageLayout from '@/components/SubPageLayout';

export default function PrivacyPage() {
  return (
    <SubPageLayout
      title="개인정보 처리방침 (Privacy Policy)"
      subtitle="회원 여러분의 개인정보 보호를 위해 최선을 다하고 있습니다."
      categoryBadge="Privacy Protection"
      icon="privacy"
    >
      <section style={{ marginBottom: '24px' }}>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--color-text-primary)', marginBottom: '8px' }}>
          1. 개인정보의 수집 및 처리 목적
        </h3>
        <p>
          Art flow map은 회원가입, 사용자 인증, 위치 기반 공방 및 이벤트 안내, 문의 응대 및 맞춤형 서비스 제공을 목적으로 최소한의 개인정보를 수집·처리합니다.
        </p>
      </section>

      <section style={{ marginBottom: '24px' }}>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--color-text-primary)', marginBottom: '8px' }}>
          2. 수집하는 개인정보 항목
        </h3>
        <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <li><strong>필수항목:</strong> 이메일 주소, 이름(디스플레이 네임), 로그인 식별자</li>
          <li><strong>자동 수집항목:</strong> 접속 IP 정보, 쿠키, 서비스 이용 기록, 위치 정보(동의 시)</li>
          <li><strong>앱 알림(안드로이드 앱, 동의 시):</strong> 푸시 알림 수신용 기기 식별 주소(FCM 토큰)</li>
        </ul>
        <p style={{ marginTop: '10px' }}>
          위치 정보는 이용자가 &apos;내 주변&apos; 기능을 사용할 때 브라우저 또는 단말기(OS)의 위치 권한 동의를 통해 취득하며, 주변 공방·지역 축제를 우선 안내하는 목적으로만 사용됩니다. 취득한 위치 정보는 서버에 저장되지 않고 이용자 기기(브라우저 세션) 내에서만 일시적으로 처리되며, 페이지를 벗어나거나 새로고침 시 즉시 소멸됩니다.
        </p>
        <p style={{ marginTop: '10px' }}>
          안드로이드 앱에서 알림 권한에 동의하신 경우, 예약 신청·승인·거절·취소 등 예약 관련 소식을 알려드리기 위해 기기 식별 주소(FCM 토큰)를 회원 계정과 연결하여 저장하며, 이 주소는 알림 발송 목적으로만 사용되고 외부에 제공되지 않습니다(알림 전달에는 구글 Firebase Cloud Messaging 서비스를 이용합니다). 로그아웃하거나 알림 권한을 해제하시면 해당 주소는 삭제 또는 사용되지 않으며, 회원 탈퇴 시 함께 파기됩니다.
        </p>
      </section>

      <section style={{ marginBottom: '24px' }}>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--color-text-primary)', marginBottom: '8px' }}>
          3. 개인정보의 제공
        </h3>
        <p>
          클래스를 예약하시면 예약 확인과 안내 연락을 위해 예약자의 이름, 이메일 주소, 연락처, 예약 내용(일시·인원)이 예약하신 공방(담당 강사)에게 제공되며, 해당 예약의 응대 목적으로만 사용됩니다.
        </p>
        <p lang="en" style={{ marginTop: '10px' }}>
          When you book a class, your name, email address, phone number and booking details (date, time, number of participants) are shared with the studio (instructor) you booked, only to confirm and handle that booking.
        </p>
      </section>

      <section style={{ marginBottom: '24px' }}>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--color-text-primary)', marginBottom: '8px' }}>
          4. 개인정보의 보유 및 파기
        </h3>
        <p>
          회원 탈퇴 요청 시 수집된 개인정보는 즉시 지체 없이 파기하며, 관계 법령에 따라 보존 의무가 있는 경우 정해진 기간 동안 안전하게 분리 보관됩니다.
        </p>
      </section>

      <section>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--color-text-primary)', marginBottom: '8px' }}>
          5. 개인정보 관련 문의 및 담당자
        </h3>
        <p>
          개인정보 보호 관련 문의 사항은 <a href="mailto:vivalabseoul@gmail.com" style={{ color: 'var(--color-accent)', fontWeight: 600 }}>vivalabseoul@gmail.com</a> 으로 연락 주시면 신속하게 답변드리겠습니다.
        </p>
      </section>
    </SubPageLayout>
  );
}
