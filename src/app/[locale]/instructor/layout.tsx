'use client';
import React from 'react';
import { usePathname } from 'next/navigation';
import OwnerAd from '@/components/ads/OwnerAd';
import { LayoutDashboard, Store, BookOpen, User, Calendar } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import RoleGuard from '@/components/RoleGuard';
import { useLanguage } from '@/context/LanguageContext';

export default function InstructorLayout({ children }: { children: React.ReactNode }) {
  const { t } = useLanguage();
  const pathname = usePathname() || '';
  // Studio-owner ads appear only on the class form and the bookings screen, as one small card
  const ownerSlot = /\/instructor\/courses\/new\/?$/.test(pathname)
    ? 'owner_class_new'
    : /\/instructor\/bookings\/?$/.test(pathname)
      ? 'owner_bookings'
      : null;

  return (
    <RoleGuard allowedRoles={['instructor', 'super_admin', 'manager']}>
      <div className="dashboard-layout">
        <Sidebar
          title={t('instructor.dashboard')}
          subtitle="Manage your workshops"
          items={[
            { href: '/instructor', label: t('instructor.dashboard'), icon: <LayoutDashboard size={18} /> },
            { href: '/instructor/profile', label: '프로필', icon: <User size={18} /> },
            { href: '/instructor/workshops', label: '스튜디오', icon: <Store size={18} /> },
            { href: '/instructor/courses', label: t('instructor.my_courses'), icon: <BookOpen size={18} /> },
            { href: '/instructor/bookings', label: '예약 현황', icon: <Calendar size={18} /> },
          ]}
        />
        <div className="dashboard-content">
          {ownerSlot && <OwnerAd slotKey={ownerSlot} />}
          {children}
        </div>
      </div>
    </RoleGuard>
  );
}
