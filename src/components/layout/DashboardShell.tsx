'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { Iconly3DNavIcon, Iconly3DShield, Nav3DIconName } from '@/components/icons/Iconly3DNavIcon';
import { AsSunnahBrandBackground } from './AsSunnahBrandBackground';
import { BreakingNewsBanner } from './BreakingNewsBanner';
import { AppModal } from '@/components/ui/AppModal';
import { getOrderedTeacherMenu, resetTeacherMenuOrder, saveTeacherMenuOrder, TeacherMenuBoxItem } from '@/lib/teacher-menu';

interface NavLinkItem {
  href: string;
  labelBn: string;
  labelEn: string;
  icon: Nav3DIconName;
  matchSection?: string;
  matchTab?: string;
}

interface NavGroup {
  id: string;
  labelBn: string;
  labelEn: string;
  icon: Nav3DIconName;
  direct?: boolean;
  items: NavLinkItem[];
}

function getTeacherPageTitle(pathname: string, isBangla: boolean): string {
  if (pathname === '/teacher/profile') return isBangla ? 'আমার প্রোফাইল' : 'My Profile';
  if (pathname.startsWith('/teacher/classes')) return isBangla ? 'আমার ক্লাস ও শিক্ষার্থীরা' : 'Classes & Students';
  if (pathname.startsWith('/teacher/attendance')) return isBangla ? 'ক্লাস হাজিরা ও কিউআর' : 'Attendance & QR';
  if (pathname.startsWith('/teacher/understanding')) return isBangla ? 'পাঠ বোঝার হার' : 'Understanding';
  if (pathname.startsWith('/teacher/questions')) return isBangla ? 'শিক্ষার্থীর প্রশ্ন' : 'Student Questions';
  if (pathname.startsWith('/teacher/assignments')) return isBangla ? 'অ্যাসাইনমেন্ট' : 'Assignments';
  if (pathname.startsWith('/teacher/materials')) return isBangla ? 'পড়াশোনার উপকরণ' : 'Study Materials';
  if (pathname.startsWith('/teacher/examinations')) return isBangla ? 'পরীক্ষা ও নম্বর' : 'Exams & Marks';
  if (pathname.startsWith('/teacher/my-leave')) return isBangla ? 'পার্সোনাল ছুটি' : 'Personal Leave';
  if (pathname.startsWith('/teacher/notices')) return isBangla ? 'নোটিশ ও বার্তা' : 'Notices & Alerts';
  return isBangla ? 'টিচার ড্যাশবোর্ড' : 'Teacher Dashboard';
}

function getPanelLabel(role: string, isBangla: boolean): string {
  if (role === 'TEACHER') return isBangla ? 'টিচার প্যানেল' : 'Teacher Panel';
  if (role === 'STUDENT') return isBangla ? 'স্টুডেন্ট প্যানেল' : 'Student Panel';
  if (role === 'RESIDENTIAL_STAFF') return isBangla ? 'আবাসিক প্যানেল' : 'Residential Panel';
  return isBangla ? 'কোঅর্ডিনেটর প্যানেল' : 'Coordinator Panel';
}

function getTeacherGroups(): NavGroup[] {
  return [
    {
      id: 'teacher_home',
      labelBn: 'ড্যাশবোর্ড',
      labelEn: 'Dashboard',
      icon: 'home',
      direct: true,
      items: [{ href: '/teacher', labelBn: 'ড্যাশবোর্ড', labelEn: 'Dashboard', icon: 'home' }],
    },
    {
      id: 'teacher_classes',
      labelBn: 'আমার ক্লাস ও শিক্ষার্থীরা',
      labelEn: 'Classes & Students',
      icon: 'users',
      direct: true,
      items: [{ href: '/teacher/classes', labelBn: 'আমার ক্লাস ও শিক্ষার্থীরা', labelEn: 'Classes & Students', icon: 'users' }],
    },
    {
      id: 'teacher_attendance',
      labelBn: 'ক্লাস হাজিরা ও কিউআর',
      labelEn: 'Attendance & QR',
      icon: 'scan',
      direct: true,
      items: [{ href: '/teacher/attendance', labelBn: 'ক্লাস হাজিরা ও কিউআর', labelEn: 'Attendance & QR', icon: 'scan' }],
    },
    {
      id: 'teacher_understanding',
      labelBn: 'পাঠ বোঝার হার ও ফিডব্যাক',
      labelEn: 'Understanding & Feedback',
      icon: 'chart',
      direct: true,
      items: [{ href: '/teacher/understanding', labelBn: 'পাঠ বোঝার হার ও ফিডব্যাক', labelEn: 'Understanding & Feedback', icon: 'chart' }],
    },
    {
      id: 'teacher_questions',
      labelBn: 'শিক্ষার্থীর প্রশ্ন ও সহায়তা',
      labelEn: 'Student Questions',
      icon: 'chat',
      direct: true,
      items: [{ href: '/teacher/questions', labelBn: 'শিক্ষার্থীর প্রশ্ন ও সহায়তা', labelEn: 'Student Questions', icon: 'chat' }],
    },
    {
      id: 'teacher_materials',
      labelBn: 'পড়াশোনার উপকরণ',
      labelEn: 'Study Materials',
      icon: 'video',
      direct: true,
      items: [{ href: '/teacher/materials', labelBn: 'পড়াশোনার উপকরণ', labelEn: 'Study Materials', icon: 'video' }],
    },
    {
      id: 'teacher_assignments',
      labelBn: 'অ্যাসাইনমেন্ট',
      labelEn: 'Assignments',
      icon: 'document',
      direct: true,
      items: [{ href: '/teacher/assignments', labelBn: 'অ্যাসাইনমেন্ট', labelEn: 'Assignments', icon: 'document' }],
    },
    {
      id: 'teacher_exams',
      labelBn: 'পরীক্ষা, প্রশ্নপত্র ও নম্বর',
      labelEn: 'Exams & Results',
      icon: 'award',
      direct: true,
      items: [{ href: '/teacher/examinations', labelBn: 'পরীক্ষা, প্রশ্নপত্র ও নম্বর', labelEn: 'Exams & Results', icon: 'award' }],
    },
    {
      id: 'teacher_notices',
      labelBn: 'জরুরি নোটিশ ও বার্তা',
      labelEn: 'Important Notices',
      icon: 'bell',
      direct: true,
      items: [{ href: '/teacher/notices', labelBn: 'জরুরি নোটিশ ও বার্তা', labelEn: 'Important Notices', icon: 'bell' }],
    },
  ];
}

function getFlatMenuForRole(role: string): NavLinkItem[] {
  if (role === 'STUDENT') {
    return [
      { href: '/student', labelBn: 'ড্যাশবোর্ড', labelEn: 'Dashboard', icon: 'home' },
      { href: '/student/classes', labelBn: 'ক্লাস রুটিন ও বিষয়ভিত্তিক ক্লাস', labelEn: 'Routine & Classes', icon: 'calendar' },
      { href: '/student/scan', labelBn: 'ক্লাস হাজিরা ও কিউআর স্ক্যান', labelEn: 'Attendance & QR Scan', icon: 'scan' },
      { href: '/student/questions', labelBn: 'শিক্ষককে প্রশ্ন করুন', labelEn: 'Ask My Teacher', icon: 'chat' },
      { href: '/student/resources', labelBn: 'পড়াশোনার উপকরণ', labelEn: 'Study Materials', icon: 'video' },
      { href: '/student/assignments', labelBn: 'অ্যাসাইনমেন্ট', labelEn: 'Assignments', icon: 'document' },
      { href: '/student/examinations', labelBn: 'অনলাইন পরীক্ষা ও ফলাফল', labelEn: 'Exams & Results', icon: 'award' },
      { href: '/student/leave', labelBn: 'ছুটির আবেদন', labelEn: 'Leave Application', icon: 'clock' },
      { href: '/student/notices', labelBn: 'জরুরি নোটিশ', labelEn: 'Important Notices', icon: 'bell' },
    ];
  }
  if (role === 'TEACHER') {
    return [
      { href: '/teacher', labelBn: 'ড্যাশবোর্ড', labelEn: 'Dashboard', icon: 'home' },
      { href: '/teacher/classes', labelBn: 'আমার ক্লাস ও শিক্ষার্থীরা', labelEn: 'Classes & Students', icon: 'users' },
      { href: '/teacher/attendance', labelBn: 'ক্লাস হাজিরা ও কিউআর', labelEn: 'Attendance & QR', icon: 'scan' },
      { href: '/teacher/understanding', labelBn: 'পাঠ বোঝার হার ও ফিডব্যাক', labelEn: 'Understanding & Feedback', icon: 'chart' },
      { href: '/teacher/questions', labelBn: 'শিক্ষার্থীর প্রশ্ন ও সহায়তা', labelEn: 'Student Questions', icon: 'chat' },
      { href: '/teacher/materials', labelBn: 'পড়াশোনার উপকরণ', labelEn: 'Study Materials', icon: 'video' },
      { href: '/teacher/assignments', labelBn: 'অ্যাসাইনমেন্ট', labelEn: 'Assignments', icon: 'document' },
      { href: '/teacher/examinations', labelBn: 'পরীক্ষা, প্রশ্নপত্র ও নম্বর', labelEn: 'Exams & Results', icon: 'award' },
      { href: '/teacher/notices', labelBn: 'জরুরি নোটিশ ও বার্তা', labelEn: 'Important Notices', icon: 'bell' },
    ];
  }
  return [
    { href: '/residential', labelBn: 'আবাসিক ব্যবস্থাপনা', labelEn: 'Residential Hub', icon: 'building' },
    { href: '/admin/leave', labelBn: 'ছুটি ও প্রত্যাবর্তন', labelEn: 'Leave & Return', icon: 'clock' },
    { href: '/admin/students', labelBn: 'শিক্ষার্থী প্রোফাইল', labelEn: 'Student Profiles', icon: 'users' },
  ];
}

function getCoordinatorGroups(): NavGroup[] {
  return [
    {
      id: 'students',
      labelBn: 'শিক্ষার্থী',
      labelEn: 'Students',
      icon: 'users',
      items: [
        { href: '/admin/registered-students', labelBn: 'নিবন্ধিত শিক্ষার্থী', labelEn: 'Registered Students', icon: 'registered' },
        { href: '/admin/attendance', labelBn: 'আজকের ক্লাস ও উপস্থিতি', labelEn: "Today's Attendance", icon: 'scan' },
        { href: '/admin/speaking-videos', labelBn: 'অ্যাসাইনমেন্ট', labelEn: 'Assignments', icon: 'video' },
        { href: '/admin/feedback', labelBn: 'পাঠ বোঝার হার ও প্রশ্ন', labelEn: 'Understanding & Questions', icon: 'chat' },
        { href: '/admin/leave', labelBn: 'ছুটি ব্যবস্থাপনা', labelEn: 'Leave Management', icon: 'clock' },
      ],
    },
    {
      id: 'residential',
      labelBn: 'রুম ও সিট ব্যবস্থাপনা',
      labelEn: 'Rooms & Seat Map',
      icon: 'building',
      items: [
        { href: '/admin/residential', labelBn: 'রুম, সিট ও ট্রান্সফার', labelEn: 'Rooms, Seats & Transfer', icon: 'building' },
        { href: '/admin/residential/attendance', labelBn: 'রুম-সিট হাজিরা ও ছুটি-ফেরত', labelEn: 'Room-Seat Roll Call & Return', icon: 'scan' },
        { href: '/admin/residential/maintenance', labelBn: 'অভিযোগ ও মেইনটেন্যান্স', labelEn: 'Incidents & Maintenance', icon: 'shield' },
        { href: '/admin/residential/clearance', labelBn: 'কোর্স-শেষ ক্লিয়ারেন্স', labelEn: 'Course-End Clearance', icon: 'document' },
      ],
    },
    {
      id: 'teachers',
      labelBn: 'শিক্ষক',
      labelEn: 'Teachers',
      icon: 'user',
      items: [
        { href: '/admin/teachers', labelBn: 'শিক্ষক তালিকা', labelEn: 'Teacher List', icon: 'user' },
        { href: '/admin/routines', labelBn: 'রুটিন ও অনুমোদন', labelEn: 'Routines (2-Step)', icon: 'calendar' },
        { href: '/admin/routines/versions', labelBn: 'রুটিন ভার্সন ও কনফ্লিক্ট', labelEn: 'Routine Versions', icon: 'document' },
        { href: '/admin/examinations', labelBn: 'পরীক্ষা ও ফলাফল', labelEn: 'Exams & Results', icon: 'award' },
      ],
    },
    {
      id: 'courses',
      labelBn: 'কোর্স, ব্যাচ ও বিভাগ',
      labelEn: 'Courses, Batches & Divisions',
      icon: 'category',
      direct: true,
      items: [
        { href: '/admin/batches', labelBn: 'কোর্স, ব্যাচ ও বিভাগ', labelEn: 'Courses, Batches & Divisions', icon: 'category' },
      ],
    },
    {
      id: 'coordinator',
      labelBn: 'ব্রেকিং-নিউজ ও নোটিশ',
      labelEn: 'Notices & Banner',
      icon: 'bell',
      direct: true,
      items: [
        { href: '/admin/notices', labelBn: 'ব্রেকিং-নিউজ ও নোটিশ', labelEn: 'Notices & Banner', icon: 'bell' },
      ],
    },
    {
      id: 'reports',
      labelBn: 'ব্যাকআপ ও অডিট লগ',
      labelEn: 'Backup & Audit Log',
      icon: 'document',
      direct: true,
      items: [
        { href: '/admin/reports', labelBn: 'ব্যাকআপ ও অডিট লগ', labelEn: 'Backup & Audit Log', icon: 'document' },
      ],
      /* Pending separate report section links for future activation when requested:
       * - attendance (/admin/reports?section=attendance)
       * - student_understanding (/admin/reports?section=student_understanding)
       * - results (/admin/reports?section=results)
       * - residential (/admin/reports?section=residential)
       * - backup (/admin/reports?section=backup)
       */
    },
  ];
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const { isBangla, toggleLang } = useLanguage();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>('light');
  const [activeQuerySection, setActiveQuerySection] = useState<string>('');
  const [activeQueryTab, setActiveQueryTab] = useState<string>('');
  const [canGoBack, setCanGoBack] = useState(false);
  const [featureFlags, setFeatureFlags] = useState<Record<string, boolean>>({});
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [headerHidden, setHeaderHidden] = useState(false);
  const [teacherMenuOpen, setTeacherMenuOpen] = useState(false);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [orderedMenu, setOrderedMenu] = useState<TeacherMenuBoxItem[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const teacherMenuRef = useRef<HTMLDivElement | null>(null);
  const [notifPos, setNotifPos] = useState<{ top: number; left?: number; right?: number }>({ top: 68, right: 24 });
  const notifRef = useRef<HTMLDivElement | null>(null);
  const notifPanelRef = useRef<HTMLDivElement | null>(null);
  const desktopSidebarRef = useRef<HTMLElement | null>(null);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const matched = getCoordinatorGroups().find((g) =>
      g.items.some((item) => {
        const bp = item.href.split('?')[0];
        return pathname === bp || pathname.startsWith(`${bp}/`);
      })
    );
    return matched ? { [matched.id]: true } : {};
  });

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('assdi_sbmc_theme');
      if (saved === 'dark') {
        setThemeMode('dark');
        document.documentElement.classList.add('dark');
      }
    } catch {
      // Ignore storage access restrictions
    }
  }, []);

  useEffect(() => {
    setOrderedMenu(getOrderedTeacherMenu());
  }, []);

  useEffect(() => {
    let lastY = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const y = window.scrollY;
        if (y <= 16) {
          setHeaderHidden(false);
        } else if (y > lastY + 4 && y > 64) {
          setHeaderHidden(true);
          setTeacherMenuOpen(false);
          setNotifOpen(false);
        } else if (y < lastY - 1) {
          setHeaderHidden(false);
        }
        lastY = y;
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!teacherMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (teacherMenuRef.current && !teacherMenuRef.current.contains(e.target as Node)) {
        setTeacherMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [teacherMenuOpen]);

  useEffect(() => {
    if (!user) return;
    fetch('/api/v1/features', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!json?.features) return;
        const map: Record<string, boolean> = {};
        for (const f of json.features) {
          map[f.featureKey] = Boolean(f.isEnabled);
        }
        setFeatureFlags(map);
      })
      .catch(() => {});

    fetch('/api/v1/notices', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!json) return;
        const list = json.notifications || [];
        setNotifications(list);
        setUnreadCount(
          typeof json.unreadNotificationsCount === 'number'
            ? json.unreadNotificationsCount
            : list.filter((n: any) => !n.isRead).length
        );
      })
      .catch(() => {});
  }, [user?.id, pathname]);

  useEffect(() => {
    if (!notifOpen) return;
    const updatePosition = () => {
      if (!notifRef.current) return;
      const rect = notifRef.current.getBoundingClientRect();
      if (window.innerWidth < 640) {
        setNotifPos({ top: Math.round(rect.bottom + 8), left: 12, right: 12 });
        return;
      }
      const isLeft = rect.left < window.innerWidth / 2;
      setNotifPos(
        isLeft
          ? { top: Math.round(rect.bottom + 8), left: Math.max(12, Math.round(rect.left)) }
          : { top: Math.round(rect.bottom + 8), right: Math.max(12, Math.round(window.innerWidth - rect.right)) }
      );
    };
    updatePosition();
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        notifRef.current &&
        !notifRef.current.contains(target) &&
        (!notifPanelRef.current || !notifPanelRef.current.contains(target))
      ) {
        setNotifOpen(false);
      }
    };
    window.addEventListener('resize', updatePosition);
    document.addEventListener('mousedown', onOutside);
    return () => {
      window.removeEventListener('resize', updatePosition);
      document.removeEventListener('mousedown', onOutside);
    };
  }, [notifOpen]);

  const markAllNotificationsRead = async () => {
    const r = await fetch('/api/v1/notices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark_notifications_read' }),
    });
    if (r.ok) {
      setNotifications([]);
      setUnreadCount(0);
    }
  };

  // Lock background page scroll when mobile sidebar drawer is open
  useEffect(() => {
    if (!mobileOpen) return;
    const count = Number(document.body.dataset.modalLockCount || '0') + 1;
    document.body.dataset.modalLockCount = String(count);
    if (count === 1) {
      document.body.dataset.prevOverflow = document.body.style.overflow || '';
      document.body.style.overflow = 'hidden';
    }
    return () => {
      const next = Math.max(0, Number(document.body.dataset.modalLockCount || '1') - 1);
      document.body.dataset.modalLockCount = String(next);
      if (next === 0) {
        document.body.style.overflow = document.body.dataset.prevOverflow || '';
        delete document.body.dataset.prevOverflow;
        delete document.body.dataset.modalLockCount;
      }
    };
  }, [mobileOpen]);

  // Prevent scroll-chaining from fixed desktop sidebar to the main page behind it
  useEffect(() => {
    const el = desktopSidebarRef.current;
    if (!el) return;
    const handleSidebarWheel = (e: WheelEvent) => {
      const nav = el.querySelector('nav');
      if (!nav || nav.scrollHeight <= nav.clientHeight) {
        e.preventDefault();
        return;
      }
      const atTop = nav.scrollTop <= 0;
      const atBottom = nav.scrollTop + nav.clientHeight >= nav.scrollHeight - 1;
      if ((e.deltaY < 0 && atTop) || (e.deltaY > 0 && atBottom)) {
        e.preventDefault();
      }
    };
    el.addEventListener('wheel', handleSidebarWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleSidebarWheel);
  }, [loading, user]);

  const getRoleHomePath = (role?: string): string => {
    if (role === 'TEACHER') return '/teacher';
    if (role === 'STUDENT') return '/student';
    if (role === 'RESIDENTIAL_STAFF') return '/residential';
    if (role === 'COORDINATOR') return '/coordinator';
    return '/admin';
  };

  const isRouteAllowedForRole = (role: string, path: string): boolean => {
    if (role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'COORDINATOR') return true;
    if (role === 'TEACHER') return path === '/teacher' || path.startsWith('/teacher/');
    if (role === 'STUDENT') return path === '/student' || path.startsWith('/student/');
    if (role === 'RESIDENTIAL_STAFF') {
      return (
        path === '/residential' ||
        path.startsWith('/residential/') ||
        path.startsWith('/admin/residential') ||
        path.startsWith('/admin/leave') ||
        path.startsWith('/admin/students')
      );
    }
    return false;
  };

  const roleAllowedHere = user ? isRouteAllowedForRole(user.role, pathname) : true;

  useEffect(() => {
    if (!loading && user && !roleAllowedHere) {
      router.replace(getRoleHomePath(user.role));
    }
  }, [loading, user, roleAllowedHere, router]);

  useEffect(() => {
    const syncParams = () => {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        setActiveQuerySection(params.get('section') || '');
        setActiveQueryTab(params.get('tab') || '');

        const roleHome = getRoleHomePath(user?.role);
        setCanGoBack(pathname !== roleHome);
      }
    };
    syncParams();
    const matched = getCoordinatorGroups().find((g) =>
      g.items.some((item) => {
        const bp = item.href.split('?')[0];
        return pathname === bp || pathname.startsWith(`${bp}/`);
      })
    );
    if (matched) {
      setOpenGroups({ [matched.id]: true });
    } else {
      setOpenGroups({});
    }
    window.addEventListener('popstate', syncParams);
    return () => window.removeEventListener('popstate', syncParams);
  }, [pathname, user?.role]);

  const handleGoBack = () => {
    const roleHome = getRoleHomePath(user?.role);
    const segments = pathname.split('/').filter(Boolean);
    // If on a nested detail page (e.g. /teacher/classes/[id] or /teacher/assignments/[id]), go to parent list
    if (segments.length >= 3 && (isTeacher || isStudent)) {
      router.push(`/${segments[0]}/${segments[1]}`);
      return;
    }
    if (pathname !== roleHome) {
      router.push(roleHome);
    } else if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    }
  };

  const toggleGroup = (groupId: string) => {
    setOpenGroups((prev) => ({ [groupId]: !prev[groupId] }));
  };

  const toggleTheme = () => {
    const next = themeMode === 'dark' ? 'light' : 'dark';
    setThemeMode(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
    try {
      window.localStorage.setItem('assdi_sbmc_theme', next);
    } catch {
      // Ignore storage errors
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen relative bg-[#F4FAF6] dark:bg-[#07131d] flex items-center justify-center">
        <AsSunnahBrandBackground />
        <div className="relative z-10 flex flex-col items-center gap-3 glass-3d-bento px-8 py-6 rounded-3xl">
          <div className="w-10 h-10 rounded-full border-4 border-emerald-200 border-t-[#13884D] animate-spin" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            {isBangla ? 'SBMC সিস্টেম লোড হচ্ছে...' : 'Loading SBMC System...'}
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen relative bg-[#F4FAF6] dark:bg-[#07131d] flex items-center justify-center p-6">
        <AsSunnahBrandBackground />
        <div className="relative z-10 glass-3d-bento rounded-3xl p-8 max-w-md w-full text-center space-y-4">
          <div className="flex justify-center">
            <Iconly3DShield size={48} />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {isBangla ? 'সেশন পাওয়া যায়নি' : 'Authentication Required'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {isBangla ? 'অনুগ্রহ করে আপনার নাম্বার ও পাসওয়ার্ড দিয়ে লগইন করুন।' : 'Please sign in with your authorized SBMC account.'}
          </p>
          <Link
            href="/login"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white text-sm font-bold hover:opacity-95 transition shadow-md"
          >
            {isBangla ? 'লগইন পেজে যান' : 'Go to Login'}
          </Link>
        </div>
      </div>
    );
  }

  const isCoordinatorPanel = user.role === 'COORDINATOR' || user.role === 'SUPER_ADMIN' || user.role === 'ADMIN';
  const isStudent = user.role === 'STUDENT';
  const isTeacher = user.role === 'TEACHER';
  const isMinimalMobile = isStudent || isTeacher;
  const flatMenu = getFlatMenuForRole(user.role);
  const rawGroups = getCoordinatorGroups();
  const isNavFeatureVisible = (href: string) => {
    if (href.includes('/admin/speaking-videos') && featureFlags.SPEAKING_VIDEOS === false) return false;
    if (href.includes('/admin/leave') && featureFlags.LEAVE_CATCHUP === false) return false;
    if (href.includes('/admin/residential/clearance') && featureFlags.RESIDENTIAL_CLEARANCE === false) return false;
    return true;
  };
  const coordinatorGroups = rawGroups
    .map((g) => ({ ...g, items: g.items.filter((it) => isNavFeatureVisible(it.href)) }))
    .filter((g) => g.items.length > 0);
  const overviewHref = user.role === 'COORDINATOR' ? '/coordinator' : '/admin';

  const isNavItemActive = (item: NavLinkItem): boolean => {
    const [basePath] = item.href.split('?');
    if (basePath === '/admin/routines') {
      return pathname === '/admin/routines';
    }
    if (pathname !== basePath && !pathname.startsWith(`${basePath}/`)) return false;
    if (item.matchSection) {
      return activeQuerySection ? activeQuerySection === item.matchSection : item.matchSection === 'attendance';
    }
    if (basePath === '/admin/students' || basePath === '/teacher/notices' || basePath === '/teacher/examinations') {
      return item.matchTab ? activeQueryTab === item.matchTab : !activeQueryTab;
    }
    return true;
  };

  const cleanUserName = user.fullName.replace(/\s*\((Coordinator|Admin|Teacher|Student)\)/gi, '').trim();

  const SidebarContent = ({ collapsed = false }: { collapsed?: boolean }) => (
    <div className="flex flex-col h-full bg-gradient-to-b from-[#F2FAF6]/95 via-white/92 to-[#EDF8F2]/95 dark:from-[#071F14]/95 dark:via-[#0A291B]/92 dark:to-[#071F14]/95 md:backdrop-blur-xl border-r border-emerald-400/30 dark:border-emerald-500/25 shadow-xl lg:shadow-md">
      {/* Luxury Frosted Brand Header inside Sidebar Shutter */}
      <div className={`h-16 border-b border-emerald-500/20 dark:border-emerald-500/25 bg-gradient-to-r from-emerald-800/12 via-emerald-600/8 to-emerald-800/5 flex items-center relative overflow-hidden ${collapsed ? 'justify-center px-2' : 'justify-between px-4 gap-2'}`}>
        <div className="hidden lg:block absolute -top-6 -left-6 w-24 h-24 rounded-full bg-emerald-500/15 blur-xl pointer-events-none" />
        <div className={`flex items-center min-w-0 relative z-10 ${collapsed ? 'justify-center' : 'gap-2.5'}`}>
          <div
            onClick={collapsed ? () => setDesktopOpen(true) : undefined}
            title={collapsed ? (isBangla ? 'সাইডবার খুলুন' : 'Expand sidebar') : undefined}
            className={`w-10 h-10 rounded-2xl bg-white/95 dark:bg-slate-800 p-1.5 shadow-md shadow-emerald-950/15 border border-emerald-400/40 shrink-0 flex items-center justify-center ${collapsed ? 'cursor-pointer hover:scale-105 transition-transform' : ''}`}
          >
            <img src="/images/as-sunnah-hd-logo.png" alt="As-Sunnah Logo" className="w-full h-full object-contain" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <h1 className="text-sm font-black tracking-tight text-[#0B4D2C] dark:text-emerald-200 leading-tight truncate">
                {isBangla ? 'আস-সুন্নাহ স্কিল ইনস্টিটিউট' : 'As-Sunnah ASSDI'}
              </h1>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 font-semibold truncate">
                {isBangla ? 'SBMC অটোমেশন সিস্টেম' : 'SBMC Automation Portal'}
              </p>
            </div>
          )}
        </div>
        {/* Borderless Back-Arrow Inside Sidebar Shutter (Collapses to Icon Rail on Desktop, Closes Drawer on Mobile) */}
        {!collapsed && (
          <button
            type="button"
            onClick={() => {
              setDesktopOpen(false);
              setMobileOpen(false);
            }}
            aria-label={isBangla ? 'সাইডবার সংকুচিত করুন' : 'Collapse sidebar'}
            title={isBangla ? 'সাইডবার সংকুচিত করুন' : 'Collapse sidebar'}
            className="relative z-10 p-1.5 rounded-xl text-[#0B4D2C] dark:text-emerald-200 hover:bg-emerald-500/15 dark:hover:bg-slate-800/80 active:scale-95 transition shrink-0 cursor-pointer"
          >
            <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4.5 6v12" opacity="0.45" />
              <path d="M19.5 12H8.5" />
              <path d="M13 7.5L8.5 12l4.5 4.5" />
            </svg>
          </button>
        )}
      </div>

      {/* Navigation Links (Full Text Mode OR Mini Icon-Rail Mode) */}
      <nav className={`flex-1 overflow-y-auto overscroll-contain ${collapsed ? 'px-2 py-3 space-y-1.5' : 'p-3 space-y-2'}`}>
        {isCoordinatorPanel ? (
          <>
            {/* Top Dashboard Link */}
            <Link
              href={overviewHref}
              onClick={() => {
                setOpenGroups({});
                setMobileOpen(false);
              }}
              title={isBangla ? 'ড্যাশবোর্ড' : 'Dashboard'}
              className={`group flex items-center transition-all duration-150 ${
                collapsed
                  ? 'w-11 h-11 mx-auto justify-center rounded-2xl'
                  : 'gap-3 px-3 py-2.5 rounded-xl text-[13.5px]'
              } ${
                pathname === '/coordinator' || pathname === '/admin' ? 'admin-nav-active' : 'admin-nav-inactive font-semibold'
              }`}
            >
              <Iconly3DNavIcon name="home" isActive={pathname === '/coordinator' || pathname === '/admin'} size={collapsed ? 24 : 24} />
              {!collapsed && <span className="truncate">{isBangla ? 'ড্যাশবোর্ড' : 'Dashboard'}</span>}
            </Link>

            {/* Analytics Overview Link */}
            <Link
              href="/admin/analytics"
              onClick={() => {
                setOpenGroups({});
                setMobileOpen(false);
              }}
              title={isBangla ? 'অ্যানালিটিক্স' : 'Analytics'}
              className={`group flex items-center transition-all duration-150 ${
                collapsed
                  ? 'w-11 h-11 mx-auto justify-center rounded-2xl'
                  : 'gap-3 px-3 py-2.5 rounded-xl text-[13.5px]'
              } ${
                pathname === '/admin/analytics' ? 'admin-nav-active' : 'admin-nav-inactive font-semibold'
              }`}
            >
              <Iconly3DNavIcon name="chart" isActive={pathname === '/admin/analytics'} size={24} />
              {!collapsed && <span className="truncate">{isBangla ? 'অ্যানালিটিক্স' : 'Analytics'}</span>}
            </Link>

            {/* Collapsible Arrow-Grouped Coordinator Sections (Icon-Rail shows all icons directly) */}
            {coordinatorGroups.map((group) => {
              const isExpanded = !!openGroups[group.id];
              const groupHasActive = group.items.some((it) => isNavItemActive(it));

              if (collapsed) {
                return (
                  <div key={group.id} className="pt-1.5 space-y-1.5">
                    <div className="mx-2.5 h-px bg-emerald-200/60 dark:bg-emerald-500/20" />
                    <div className="space-y-1.5">
                      {group.items.map((item) => {
                        const active = isNavItemActive(item);
                        const itemLabel = isBangla ? item.labelBn : item.labelEn;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            title={itemLabel}
                            onClick={() => {
                              if (item.matchSection) setActiveQuerySection(item.matchSection);
                              setActiveQueryTab(item.matchTab || '');
                              setMobileOpen(false);
                            }}
                            className={`group flex items-center w-11 h-11 mx-auto justify-center rounded-2xl transition-all duration-150 ${
                              active ? 'admin-nav-active' : 'admin-nav-inactive font-semibold'
                            }`}
                          >
                            <Iconly3DNavIcon name={item.icon} isActive={active} size={23} />
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              if (group.direct && group.items[0]) {
                const targetItem = group.items[0];
                const active = isNavItemActive(targetItem);
                return (
                  <Link
                    key={group.id}
                    href={targetItem.href}
                    onClick={() => {
                      setOpenGroups({});
                      setMobileOpen(false);
                    }}
                    className={`group flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] transition-all duration-150 ${
                      active ? 'admin-nav-active' : 'admin-nav-inactive font-semibold'
                    }`}
                  >
                    <Iconly3DNavIcon name={group.icon} isActive={active} size={22} />
                    <span className="truncate">{isBangla ? group.labelBn : group.labelEn}</span>
                  </Link>
                );
              }

              return (
                <div key={group.id} className="space-y-1 pt-0.5">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-extrabold tracking-wide transition-colors cursor-pointer ${
                      groupHasActive
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/60 text-[#0B4D2C] dark:text-emerald-300'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-emerald-50/60 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Iconly3DNavIcon name={group.icon} isActive={groupHasActive} size={20} />
                      <span className="truncate">{isBangla ? group.labelBn : group.labelEn}</span>
                    </span>
                    <svg
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                    >
                      <path d="M5 7.5L10 12.5L15 7.5" />
                    </svg>
                  </button>

                  {isExpanded && (
                    <div className="pl-3 ml-2.5 border-l-2 border-emerald-200/70 dark:border-emerald-500/25 space-y-1">
                      {group.items.map((item) => {
                        const active = isNavItemActive(item);
                        const itemLabel = isBangla ? item.labelBn : item.labelEn;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            title={itemLabel}
                            onClick={() => {
                              if (item.matchSection) setActiveQuerySection(item.matchSection);
                              setActiveQueryTab(item.matchTab || '');
                              setMobileOpen(false);
                            }}
                            className={`group flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[12.5px] transition-all duration-150 ${
                              active ? 'admin-nav-active' : 'admin-nav-inactive font-semibold'
                            }`}
                          >
                            <Iconly3DNavIcon name={item.icon} isActive={active} size={20} />
                            <span className="truncate">{itemLabel}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        ) : user.role === 'TEACHER' ? (
          getTeacherGroups().map((group) => {
            const isExpanded = !!openGroups[group.id];
            const groupHasActive = group.items.some((it) => isNavItemActive(it));

            if (collapsed) {
              return (
                <div key={group.id} className="space-y-1.5">
                  {group.items.map((item) => {
                    const active = isNavItemActive(item);
                    const itemLabel = isBangla ? item.labelBn : item.labelEn;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        title={itemLabel}
                        onClick={() => {
                          setActiveQueryTab(item.matchTab || '');
                          setMobileOpen(false);
                        }}
                        className={`group flex items-center w-11 h-11 mx-auto justify-center rounded-2xl transition-all duration-150 ${
                          active ? 'admin-nav-active' : 'admin-nav-inactive font-semibold'
                        }`}
                      >
                        <Iconly3DNavIcon name={item.icon} isActive={active} size={23} />
                      </Link>
                    );
                  })}
                </div>
              );
            }

            if (group.direct && group.items[0]) {
              const targetItem = group.items[0];
              const active = isNavItemActive(targetItem);
              return (
                <Link
                  key={group.id}
                  href={targetItem.href}
                  onClick={() => {
                    setOpenGroups({});
                    setMobileOpen(false);
                  }}
                  className={`group flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] transition-all duration-150 ${
                    active ? 'admin-nav-active' : 'admin-nav-inactive font-semibold'
                  }`}
                >
                  <Iconly3DNavIcon name={group.icon} isActive={active} size={22} />
                  <span className="truncate">{isBangla ? group.labelBn : group.labelEn}</span>
                </Link>
              );
            }

            return (
              <div key={group.id} className="space-y-1 pt-0.5">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-extrabold tracking-wide transition-colors cursor-pointer ${
                    groupHasActive
                      ? 'bg-emerald-50/90 dark:bg-emerald-950/60 text-[#0B4D2C] dark:text-emerald-300'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-emerald-50/60 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Iconly3DNavIcon name={group.icon} isActive={groupHasActive} size={20} />
                    <span className="truncate">{isBangla ? group.labelBn : group.labelEn}</span>
                  </span>
                  <svg
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                  >
                    <path d="M5 7.5L10 12.5L15 7.5" />
                  </svg>
                </button>

                {isExpanded && (
                  <div className="pl-3 ml-2.5 border-l-2 border-emerald-200/70 dark:border-emerald-500/25 space-y-1">
                    {group.items.map((item) => {
                      const active = isNavItemActive(item);
                      const itemLabel = isBangla ? item.labelBn : item.labelEn;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          title={itemLabel}
                          onClick={() => {
                            setActiveQueryTab(item.matchTab || '');
                            setMobileOpen(false);
                          }}
                          className={`group flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[12.5px] transition-all duration-150 ${
                            active ? 'admin-nav-active' : 'admin-nav-inactive font-semibold'
                          }`}
                        >
                          <Iconly3DNavIcon name={item.icon} isActive={active} size={20} />
                          <span className="truncate">{itemLabel}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        ) : (
          flatMenu.map((item) => {
            const isActive = pathname === item.href;
            const itemLabel = isBangla ? item.labelBn : item.labelEn;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={itemLabel}
                onClick={() => setMobileOpen(false)}
                className={`group flex items-center transition-all duration-150 ${
                  collapsed
                    ? 'w-11 h-11 mx-auto justify-center rounded-2xl'
                    : 'gap-3 px-3 py-2.5 rounded-xl text-[13.5px]'
                } ${
                  isActive ? 'admin-nav-active' : 'admin-nav-inactive font-semibold'
                }`}
              >
                <Iconly3DNavIcon name={item.icon} isActive={isActive} size={24} />
                {!collapsed && <span className="truncate">{itemLabel}</span>}
              </Link>
            );
          })
        )}
      </nav>

      {/* Active User Account & Logout (Supports Full & Compact Icon-Rail Modes) */}
      <div className={`border-t border-emerald-500/20 dark:border-emerald-500/20 bg-emerald-50/40 dark:bg-slate-900/50 ${collapsed ? 'p-2 space-y-2 flex flex-col items-center' : 'p-3 space-y-2.5'}`}>
        {user.role === 'TEACHER' ? (
          <Link
            href="/teacher/profile"
            onClick={() => setMobileOpen(false)}
            title={collapsed ? `${cleanUserName} — ${getPanelLabel(user.role, isBangla)}` : isBangla ? 'প্রোফাইল দেখুন' : 'View Profile'}
            className={`flex items-center rounded-xl py-1 hover:bg-emerald-100/70 dark:hover:bg-slate-800/70 transition ${collapsed ? 'justify-center px-1' : 'gap-2.5 px-2 w-full'}`}
          >
            <div className="w-9 h-9 rounded-xl bg-white/90 dark:bg-slate-800 border border-emerald-200/80 dark:border-emerald-500/30 flex items-center justify-center shrink-0 shadow-2xs">
              <Iconly3DNavIcon name="user" isActive size={22} />
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{cleanUserName}</p>
                <p className="text-[11px] font-bold text-[#0B4D2C] dark:text-emerald-300 truncate">
                  {isBangla ? 'প্রোফাইল ও ক্লাস দেখুন →' : 'View Profile →'}
                </p>
              </div>
            )}
          </Link>
        ) : (
          <div
            title={collapsed ? `${cleanUserName} — ${getPanelLabel(user.role, isBangla)}` : undefined}
            className={`flex items-center ${collapsed ? 'justify-center' : 'gap-2.5 px-2 w-full'}`}
          >
            <div className="w-9 h-9 rounded-xl bg-white/90 dark:bg-slate-800 border border-emerald-200/80 dark:border-emerald-500/30 flex items-center justify-center shrink-0 shadow-2xs">
              <Iconly3DNavIcon name="user" isActive size={22} />
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{cleanUserName}</p>
                <p className="text-[11px] font-bold text-[#0B4D2C] dark:text-emerald-300 truncate">
                  {getPanelLabel(user.role, isBangla)}
                </p>
              </div>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            try {
              window.sessionStorage.removeItem('assdi_sbmc_nav_stack');
            } catch {
              // Ignore storage errors
            }
            logout();
          }}
          title={isBangla ? 'লগআউট করুন' : 'Sign Out'}
          aria-label={isBangla ? 'লগআউট করুন' : 'Sign Out'}
          className={`flex items-center justify-center rounded-xl border border-rose-200/80 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-xs font-bold transition cursor-pointer ${
            collapsed ? 'w-10 h-10 p-0' : 'w-full gap-2 px-3 py-2'
          }`}
        >
          <Iconly3DNavIcon name="logout" isActive={false} size={18} />
          {!collapsed && <span>{isBangla ? 'লগআউট করুন' : 'Sign Out'}</span>}
        </button>
      </div>
    </div>
  );

  if (!roleAllowedHere) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F3F7F5] dark:bg-[#07131d] p-4">
        <div className="glass-3d-bento rounded-2xl px-6 py-4 text-sm font-bold text-[#0B4D2C] dark:text-emerald-300">
          {isBangla ? 'আপনার প্যানেলে রিডাইরেক্ট করা হচ্ছে...' : 'Redirecting to your portal...'}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full flex relative overflow-x-hidden bg-[#F4FAF6]/70 dark:bg-[#07131d]/95 text-[#18181B] dark:text-slate-100">
      {/* Stationary As-Sunnah Brand Corner Waves & Exact Centered HD Watermark */}
      <AsSunnahBrandBackground />

      {/* Fixed Desktop Sidebar (Smooth Expand <-> Mini Icon-Rail) */}
      <aside
        ref={desktopSidebarRef}
        className={`hidden lg:block shrink-0 fixed inset-y-0 left-0 z-30 overscroll-contain transition-[width] duration-300 ease-out ${
          desktopOpen ? 'w-68' : 'w-[72px]'
        }`}
      >
        <SidebarContent collapsed={!desktopOpen} />
      </aside>

      {/* Mobile Drawer (Hidden for Students — Students use clean 2-col app boxes & Back button on mobile) */}
      {!isStudent && mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex overscroll-contain">
          <div className="fixed inset-0 bg-slate-950/50 touch-none" onClick={() => setMobileOpen(false)} />
          <div className="relative w-[84vw] max-w-[310px] h-full z-10 rounded-r-[28px] overflow-hidden overscroll-contain">
            <SidebarContent collapsed={false} />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 relative z-10 transition-[padding] duration-300 ease-out ${
          desktopOpen ? 'lg:pl-68' : 'lg:pl-[72px]'
        }`}
      >
        {/* Clean Minimal Frosted Glass Header */}
        {isTeacher ? (
          <header className={`sticky top-0 z-40 h-16 px-4 sm:px-6 flex items-center justify-between gap-2 bg-white/85 dark:bg-slate-900/85 backdrop-blur-lg border-b-2 border-[#CDEED8]/80 dark:border-emerald-500/20 shadow-2xs transition-transform duration-150 ease-out ${headerHidden ? '-translate-y-full' : 'translate-y-0'}`}>
            {pathname === '/teacher' ? (
              <>
                {/* Home Page Left: 3-Line Menu Bar + Notification Bell */}
                <div className="flex items-center gap-2">
                  <div ref={teacherMenuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setTeacherMenuOpen((v) => !v)}
                      className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-emerald-200/80 dark:border-slate-700 bg-white/90 dark:bg-slate-800/85 text-[#0B4D2C] dark:text-emerald-200 hover:bg-emerald-50 active:scale-95 transition cursor-pointer shadow-2xs"
                      aria-label={isBangla ? 'মেনু' : 'Menu'}
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="w-4 h-4" aria-hidden="true">
                        <path d="M4 7h16M4 12h16M4 17h16" />
                      </svg>
                    </button>

                    {teacherMenuOpen && (
                      <div className="absolute left-0 mt-2 w-56 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-emerald-200/80 dark:border-emerald-500/30 shadow-xl py-1.5 z-50 text-xs font-bold">
                        <Link
                          href="/teacher/profile"
                          onClick={() => setTeacherMenuOpen(false)}
                          className="flex items-center justify-between px-4 py-2.5 text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-slate-800"
                        >
                          <span>{isBangla ? 'আমার প্রোফাইল' : 'My Profile'}</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            toggleTheme();
                            setTeacherMenuOpen(false);
                          }}
                          className="w-full text-left flex items-center justify-between px-4 py-2.5 text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <span>{themeMode === 'dark' ? (isBangla ? 'লাইট মোড' : 'Light Mode') : (isBangla ? 'ডার্ক মোড' : 'Dark Mode')}</span>
                          <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {themeMode === 'dark' ? 'Dark' : 'Light'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            toggleLang();
                            setTeacherMenuOpen(false);
                          }}
                          className="w-full text-left flex items-center justify-between px-4 py-2.5 text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <span>{isBangla ? 'ভাষা পরিবর্তন' : 'Language'}</span>
                          <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-emerald-50 text-[#0B4D2C]">
                            {isBangla ? 'English' : 'বাংলা'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOrderedMenu(getOrderedTeacherMenu());
                            setTeacherMenuOpen(false);
                            setShowOrderModal(true);
                          }}
                          className="w-full text-left flex items-center justify-between px-4 py-2.5 text-[#0B4D2C] dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <span>{isBangla ? 'মেনু সাজান' : 'Reorder Menu'}</span>
                        </button>
                        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                        <button
                          type="button"
                          onClick={() => {
                            setTeacherMenuOpen(false);
                            logout();
                          }}
                          className="w-full text-left px-4 py-2.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                        >
                          {isBangla ? 'লগআউট করুন' : 'Sign Out'}
                        </button>
                      </div>
                    )}
                  </div>

                  <div ref={notifRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setNotifOpen((prev) => !prev)}
                      className="relative inline-flex items-center justify-center p-2 rounded-xl border border-emerald-200/80 dark:border-slate-700 bg-white/85 dark:bg-slate-800/80 text-[#0B4D2C] dark:text-emerald-300 hover:bg-emerald-50 transition cursor-pointer"
                      aria-label={isBangla ? 'নোটিফিকেশন' : 'Notifications'}
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
                        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                      </svg>
                      {unreadCount > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center font-numeric">
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                      )}
                    </button>
                  </div>
                </div>

                {/* Home Page Right: Profile Avatar */}
                <div className="flex items-center gap-2">
                  <Link
                    href="/teacher/profile"
                    className="flex items-center gap-2 p-1 sm:pl-1.5 sm:pr-3 sm:py-1 rounded-full glass-emerald-card-subtle text-[#0B4D2C] dark:text-emerald-200 text-xs font-bold hover:bg-emerald-100/70 transition"
                    title={isBangla ? 'আমার প্রোফাইল দেখুন' : 'View My Profile'}
                  >
                    {(user as any).teacherProfile?.photoUrl ? (
                      <img
                        src={(user as any).teacherProfile.photoUrl}
                        alt={cleanUserName}
                        className="w-8 h-8 sm:w-7 sm:h-7 rounded-full object-cover border border-emerald-400/60 shrink-0"
                      />
                    ) : (
                      <span className="w-8 h-8 sm:w-7 sm:h-7 rounded-full bg-emerald-600/15 border border-emerald-500/35 flex items-center justify-center text-[#0B4D2C] dark:text-emerald-200 shrink-0">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
                          <circle cx="12" cy="8" r="4" />
                          <path d="M5 20a7 7 0 0 1 14 0" />
                        </svg>
                      </span>
                    )}
                    <span className="hidden sm:inline truncate max-w-[140px]">{cleanUserName}</span>
                  </Link>
                </div>
              </>
            ) : (
              <>
                {/* Sub-page Left: Back Button (No Profile Icon, Clean Centered Title) */}
                <div className="flex items-center gap-2 w-12 sm:w-28 shrink-0">
                  <button
                    type="button"
                    onClick={handleGoBack}
                    className="lg:hidden inline-flex items-center gap-1 p-2 sm:px-3 sm:py-1.5 rounded-full sm:rounded-xl border border-emerald-200/90 dark:border-emerald-500/30 bg-white/90 dark:bg-slate-800/80 text-[#0B4D2C] dark:text-emerald-200 hover:bg-emerald-50 active:scale-95 transition cursor-pointer shadow-2xs text-xs font-bold"
                    aria-label={isBangla ? 'ফিরে যান' : 'Back'}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
                      <path d="M15 18l-6-6 6-6" />
                    </svg>
                    <span className="hidden sm:inline">{isBangla ? 'ফিরে যান' : 'Back'}</span>
                  </button>
                </div>

                {/* Sub-page Center: Page Title Only (No Icons) */}
                <h1 className="flex-1 text-center text-sm sm:text-base font-extrabold text-[#0B4D2C] dark:text-emerald-200 truncate px-2">
                  {getTeacherPageTitle(pathname, isBangla)}
                </h1>

                {/* Sub-page Right: Three-Dot Menu */}
                <div className="w-12 sm:w-28 shrink-0 flex justify-end">
                  <div ref={teacherMenuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setTeacherMenuOpen((v) => !v)}
                      className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-emerald-200/80 dark:border-slate-700 bg-white/90 dark:bg-slate-800/85 text-[#0B4D2C] dark:text-emerald-200 hover:bg-emerald-50 active:scale-95 transition cursor-pointer shadow-2xs"
                      aria-label={isBangla ? 'সেটিংস মেনু' : 'Settings menu'}
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="w-4 h-4" aria-hidden="true">
                        <path d="M4 7h16M4 12h16M4 17h16" />
                      </svg>
                    </button>

                    {teacherMenuOpen && (
                      <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-emerald-200/80 dark:border-emerald-500/30 shadow-xl py-1.5 z-50 text-xs font-bold">
                        <Link
                          href="/teacher/profile"
                          onClick={() => setTeacherMenuOpen(false)}
                          className="flex items-center justify-between px-4 py-2.5 text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-slate-800"
                        >
                          <span>{isBangla ? 'আমার প্রোফাইল' : 'My Profile'}</span>
                          </Link>
                        <button
                          type="button"
                          onClick={() => {
                            toggleTheme();
                            setTeacherMenuOpen(false);
                          }}
                          className="w-full text-left flex items-center justify-between px-4 py-2.5 text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <span>{themeMode === 'dark' ? (isBangla ? 'লাইট মোড' : 'Light Mode') : (isBangla ? 'ডার্ক মোড' : 'Dark Mode')}</span>
                          <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {themeMode === 'dark' ? 'Dark' : 'Light'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            toggleLang();
                            setTeacherMenuOpen(false);
                          }}
                          className="w-full text-left flex items-center justify-between px-4 py-2.5 text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <span>{isBangla ? 'ভাষা পরিবর্তন' : 'Language'}</span>
                          <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-emerald-50 text-[#0B4D2C]">
                            {isBangla ? 'English' : 'বাংলা'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOrderedMenu(getOrderedTeacherMenu());
                            setTeacherMenuOpen(false);
                            setShowOrderModal(true);
                          }}
                          className="w-full text-left flex items-center justify-between px-4 py-2.5 text-[#0B4D2C] dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <span>{isBangla ? 'মেনু সাজান' : 'Reorder Menu'}</span>
                          </button>
                        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                        <button
                          type="button"
                          onClick={() => {
                            setTeacherMenuOpen(false);
                            logout();
                          }}
                          className="w-full text-left px-4 py-2.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                        >
                          {isBangla ? 'লগআউট করুন' : 'Sign Out'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </header>
        ) : (
        <header
            className={`sticky top-0 z-40 h-16 px-4 sm:px-6 flex items-center justify-between gap-2 sm:gap-3 transition-transform duration-150 ease-out ${headerHidden ? '-translate-y-full' : 'translate-y-0'} ${
              isStudent
                ? 'bg-transparent border-b-0 shadow-none sm:bg-white/88 sm:dark:bg-slate-900/88 sm:md:backdrop-blur-lg sm:border-b-2 sm:border-[#CDEED8]/80 sm:dark:border-emerald-500/20 sm:shadow-2xs'
                : 'bg-white/85 dark:bg-slate-900/85 backdrop-blur-lg border-b-2 border-[#CDEED8]/80 dark:border-emerald-500/20 shadow-2xs'
            }`}
          >
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
                    setDesktopOpen(true);
                  } else if (!isMinimalMobile) {
                    setMobileOpen(true);
                  }
                }}
                className={`${desktopOpen ? 'lg:hidden' : 'lg:inline-flex'} ${isMinimalMobile ? 'hidden lg:inline-flex' : 'inline-flex'} items-center justify-center p-2 -ml-1 rounded-xl text-[#0B4D2C] dark:text-emerald-300 hover:bg-emerald-500/10 dark:hover:bg-slate-800/70 active:scale-95 transition cursor-pointer shrink-0`}
                aria-label={isBangla ? 'সাইডবার খুলুন' : 'Open sidebar'}
                title={isBangla ? 'সাইডবার খুলুন' : 'Open sidebar'}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="w-5 h-5" aria-hidden="true">
                  <path d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
  
              {((isStudent && pathname !== '/student') || (isTeacher && pathname !== '/teacher')) && (
                <button
                  type="button"
                  onClick={handleGoBack}
                  className="sm:hidden inline-flex items-center justify-center w-9 h-9 rounded-full border border-emerald-200/90 dark:border-emerald-500/30 bg-white/90 dark:bg-slate-800/80 text-[#0B4D2C] dark:text-emerald-200 active:scale-95 transition cursor-pointer shadow-2xs shrink-0"
                  aria-label={isBangla ? 'ফিরে যান' : 'Back'}
                  title={isBangla ? 'ফিরে যান' : 'Back'}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
                    <path d="M19 12H5" />
                    <path d="M11.5 18.5L5 12l6.5-6.5" />
                  </svg>
                </button>
              )}
  
              {((isStudent && pathname !== '/student') || (isTeacher && pathname !== '/teacher')) && (
              <button
                type="button"
                onClick={handleGoBack}
                disabled={!canGoBack}
                className={`hidden sm:inline-flex lg:hidden items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition shrink-0 ${
                  canGoBack
                    ? 'border-emerald-200/90 dark:border-emerald-500/30 bg-emerald-50/90 dark:bg-emerald-950/60 text-[#0B4D2C] dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/70 active:scale-95 cursor-pointer shadow-2xs'
                    : 'border-slate-200/70 dark:border-slate-700/60 bg-white/50 dark:bg-slate-800/40 text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-65'
                }`}
                title={isBangla ? 'আগের পেজে ফিরে যান' : 'Go back to previous page'}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5" aria-hidden="true">
                  <path d="M19 12H5" />
                  <path d="M11.5 18.5L5 12l6.5-6.5" />
                </svg>
                <span>{isBangla ? 'ফিরে যান' : 'Back'}</span>
              </button>
              )}
  
              {isTeacher && (
                <span className="text-xs sm:text-sm font-extrabold text-[#0B4D2C] dark:text-emerald-200 truncate max-w-[170px] sm:max-w-xs">
                  {getTeacherPageTitle(pathname, isBangla)}
                </span>
              )}
            </div>
  
            <div className={`flex items-center gap-2 shrink-0 ${isMinimalMobile ? 'flex-1 lg:flex-initial justify-between lg:justify-end' : ''}`}>
              <div className="flex items-center gap-2">
                {isStudent && pathname === '/student' && (
                  <div ref={teacherMenuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setTeacherMenuOpen((v) => !v)}
                      className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-emerald-200/80 dark:border-slate-700 bg-white/90 dark:bg-slate-800/85 text-[#0B4D2C] dark:text-emerald-200 hover:bg-emerald-50 active:scale-95 transition cursor-pointer shadow-2xs"
                      aria-label={isBangla ? 'মেনু' : 'Menu'}
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="w-4 h-4" aria-hidden="true">
                        <path d="M4 7h16M4 12h16M4 17h16" />
                      </svg>
                    </button>

                    {teacherMenuOpen && (
                      <div className="absolute left-0 mt-2 w-52 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-emerald-200/80 dark:border-emerald-500/30 shadow-xl py-1.5 z-50 text-xs font-bold">
                        <Link
                          href="/student/profile"
                          onClick={() => setTeacherMenuOpen(false)}
                          className="block px-4 py-2.5 text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-slate-800"
                        >
                          {isBangla ? 'আমার প্রোফাইল' : 'My Profile'}
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            toggleTheme();
                            setTeacherMenuOpen(false);
                          }}
                          className="w-full text-left flex items-center justify-between px-4 py-2.5 text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <span>{themeMode === 'dark' ? (isBangla ? 'লাইট মোড' : 'Light Mode') : (isBangla ? 'ডার্ক মোড' : 'Dark Mode')}</span>
                          <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {themeMode === 'dark' ? 'Dark' : 'Light'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            toggleLang();
                            setTeacherMenuOpen(false);
                          }}
                          className="w-full text-left flex items-center justify-between px-4 py-2.5 text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <span>{isBangla ? 'ভাষা পরিবর্তন' : 'Language'}</span>
                          <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-emerald-50 text-[#0B4D2C]">
                            {isBangla ? 'English' : 'বাংলা'}
                          </span>
                        </button>
                        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                        <button
                          type="button"
                          onClick={() => {
                            setTeacherMenuOpen(false);
                            logout();
                          }}
                          className="w-full text-left px-4 py-2.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                        >
                          {isBangla ? 'লগআউট করুন' : 'Sign Out'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

              {/* Incoming Notifications Bell Popover */}
              <div ref={notifRef} className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  className="relative inline-flex items-center justify-center p-2 rounded-xl border border-emerald-200/80 dark:border-slate-700 bg-white/85 dark:bg-slate-800/80 text-[#0B4D2C] dark:text-emerald-300 hover:bg-emerald-50 transition cursor-pointer"
                  aria-label={isBangla ? 'নোটিফিকেশন' : 'Notifications'}
                  title={isBangla ? 'নোটিফিকেশন' : 'Notifications'}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
                    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center font-numeric">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </button>
  
                {notifOpen &&
                  typeof document !== 'undefined' &&
                  createPortal(
                    <div
                      ref={notifPanelRef}
                      style={{
                        position: 'fixed',
                        top: notifPos.top,
                        ...(notifPos.left !== undefined ? { left: notifPos.left } : {}),
                        ...(notifPos.right !== undefined ? { right: notifPos.right } : {}),
                        zIndex: 9999,
                      }}
                      className="sm:w-80 max-w-[340px] sm:max-w-none glass-modal-card rounded-2xl overflow-hidden"
                    >
                      <div className="px-4 py-3 border-b border-emerald-100 dark:border-slate-800 flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                          {isBangla ? 'নোটিফিকেশন ও বার্তা' : 'Notifications'}
                        </span>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={markAllNotificationsRead}
                            className="text-[11px] font-bold text-[#0B4D2C] hover:underline cursor-pointer"
                          >
                            {isBangla ? 'ক্লিয়ার অল' : 'Clear All'}
                          </button>
                        )}
                      </div>
                      <div className="max-h-72 overflow-y-auto modal-scroll-clean divide-y divide-slate-100 dark:divide-slate-800">
                        {notifications.filter((n: any) => !n.isRead).length === 0 ? (
                          <p className="p-6 text-center text-xs text-slate-500">
                            {isBangla ? 'কোনো নতুন নোটিফিকেশন নেই।' : 'No new notifications.'}
                          </p>
                        ) : (
                          notifications
                            .filter((n: any) => !n.isRead)
                            .slice(0, 12)
                            .map((nf: any) => (
                              <button
                                key={nf.id}
                                type="button"
                                onClick={async () => {
                                  fetch('/api/v1/notices', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ action: 'mark_notification_read', notificationId: nf.id }),
                                  }).catch(() => {});
                                  setNotifications((prev) => prev.filter((item) => item.id !== nf.id));
                                  setUnreadCount((c) => Math.max(0, c - 1));
                                  setNotifOpen(false);
                                  if (nf.linkUrl) router.push(nf.linkUrl);
                                }}
                                className="w-full text-left px-4 py-2.5 text-xs hover:bg-emerald-50/70 bg-emerald-50/50 dark:bg-emerald-950/30 transition cursor-pointer"
                              >
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-bold text-slate-900 dark:text-white line-clamp-1">{nf.title}</p>
                                {!nf.isRead && <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0 mt-1" />}
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5">{nf.body}</p>
                            </button>
                          ))
                        )}
                      </div>
                      {user.role === 'TEACHER' && (
                        <div className="px-4 py-2.5 border-t border-emerald-100 dark:border-slate-800 bg-emerald-50/40 flex items-center justify-between text-[11px]">
                          <Link
                            href="/teacher/notices"
                            onClick={() => setNotifOpen(false)}
                            className="font-bold text-[#0B4D2C] hover:underline"
                          >
                            {isBangla ? 'নোটিফিকেশন ও নোটিশ পাঠান →' : 'Send Notification / Notice →'}
                          </Link>
                          <Link
                            href="/teacher/profile"
                            onClick={() => setNotifOpen(false)}
                            className="font-bold text-slate-600 hover:underline"
                          >
                            {isBangla ? 'প্রোফাইল' : 'Profile'}
                          </Link>
                        </div>
                      )}
                    </div>,
                    document.body
                  )}
              </div>
              </div>
  
              {isStudent ? (
                <span className="hidden sm:inline-block text-xs sm:text-sm font-extrabold text-[#0B4D2C] dark:text-emerald-200 truncate max-w-[260px]">
                  {isBangla ? 'আস-সুন্নাহ স্কিল ডেভেলপমেন্ট ইনস্টিটিউট' : 'As-Sunnah Skill Development Institute'}
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="inline-flex px-2.5 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-slate-700 text-xs font-bold transition cursor-pointer"
                    title={isBangla ? 'লাইট / ডার্ক মোড' : 'Light / Dark Theme'}
                  >
                    {themeMode === 'dark' ? (isBangla ? 'লাইট মোড' : 'Light') : (isBangla ? 'ডার্ক মোড' : 'Dark')}
                  </button>
                  <button
                    type="button"
                    onClick={toggleLang}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#CDEED8] dark:border-emerald-500/30 bg-[#EAF7EE] dark:bg-emerald-950/60 text-[#0B4D2C] dark:text-emerald-300 hover:bg-emerald-100 text-xs font-bold transition cursor-pointer"
                  >
                    <span>{isBangla ? 'English' : 'বাংলা'}</span>
                  </button>
                </>
              )}
              {user.role === 'TEACHER' ? (
                <Link
                  href="/teacher/profile"
                  className="flex items-center gap-2 p-1 sm:pl-1.5 sm:pr-3 sm:py-1 rounded-full glass-emerald-card-subtle text-[#0B4D2C] dark:text-emerald-200 text-xs font-bold hover:bg-emerald-100/70 transition"
                  title={isBangla ? 'আমার প্রোফাইল দেখুন' : 'View My Profile'}
                >
                  {(user as any).teacherProfile?.photoUrl ? (
                    <img
                      src={(user as any).teacherProfile.photoUrl}
                      alt={cleanUserName}
                      className="w-8 h-8 sm:w-7 sm:h-7 rounded-full object-cover border border-emerald-400/60 shrink-0"
                    />
                  ) : (
                    <span className="w-8 h-8 sm:w-7 sm:h-7 rounded-full bg-emerald-600/15 border border-emerald-500/35 flex items-center justify-center text-[#0B4D2C] dark:text-emerald-200 shrink-0">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
                        <circle cx="12" cy="8" r="4" />
                        <path d="M5 20a7 7 0 0 1 14 0" />
                      </svg>
                    </span>
                  )}
                  <span className="hidden sm:inline truncate max-w-[150px]">{cleanUserName}</span>
                </Link>
              ) : isStudent ? (
                <Link
                  href="/student/profile"
                  className="flex items-center gap-2 p-1 sm:pl-1.5 sm:pr-3 sm:py-1 rounded-full glass-emerald-card-subtle text-[#0B4D2C] dark:text-emerald-200 text-xs font-bold hover:bg-emerald-100/70 transition"
                  title={isBangla ? 'আমার প্রোফাইল দেখুন' : 'View My Profile'}
                >
                  {(user as any).studentProfile?.photoUrl ? (
                    <img
                      src={(user as any).studentProfile.photoUrl}
                      alt={cleanUserName}
                      className="w-8 h-8 sm:w-7 sm:h-7 rounded-full object-cover border border-emerald-400/60 shrink-0"
                    />
                  ) : (
                    <span className="w-8 h-8 sm:w-7 sm:h-7 rounded-full bg-emerald-600/15 border border-emerald-500/35 flex items-center justify-center text-[#0B4D2C] dark:text-emerald-200 shrink-0">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
                        <circle cx="12" cy="8" r="4" />
                        <path d="M5 20a7 7 0 0 1 14 0" />
                      </svg>
                    </span>
                  )}
                  <span className="hidden sm:inline truncate max-w-[150px]">{cleanUserName}</span>
                </Link>
              ) : (
                <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-xl glass-emerald-card-subtle text-[#0B4D2C] dark:text-emerald-200 text-xs font-bold">
                  <Iconly3DShield size={22} />
                  <span>{getPanelLabel(user.role, isBangla)}</span>
                </div>
              )}
            </div>
          </header>
  
  
        )}

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 w-full">
          {featureFlags.BREAKING_BANNER !== false &&
            ((!isStudent || pathname === '/student' || pathname === '/student/notices') && (!isTeacher || pathname === '/teacher' || pathname === '/teacher/notices')) && (
              <BreakingNewsBanner />
            )}
          {children}
        </main>

        {/* Bilingual Footer */}
        <footer className={`px-6 py-3.5 text-center text-xs text-slate-600/90 dark:text-slate-400 ${isTeacher ? 'bg-transparent border-t-0 sm:border-t sm:border-emerald-200/60 sm:dark:border-emerald-500/20 sm:bg-white/75 sm:dark:bg-slate-900/75 sm:backdrop-blur-md' : 'border-t border-emerald-200/60 dark:border-emerald-500/20 bg-white/75 dark:bg-slate-900/75 backdrop-blur-md'}`}>
          {isBangla
            ? 'আস-সুন্নাহ স্কিল ডেভেলপমেন্ট ইনস্টিটিউট (ASSDI) • SBMC'
            : 'As-Sunnah Skill Development Institute (ASSDI) • SBMC'}
        </footer>
      </div>

      {isTeacher && (
        <AppModal
          open={showOrderModal}
          onClose={() => setShowOrderModal(false)}
          title={isBangla ? 'হোম পেজের মেনু সাজান' : 'Customize Home Menu Order'}
          subtitle={isBangla ? 'যেকোনো অপশন উপরে বা নিচে সরিয়ে নিজের মতো সাজিয়ে নিন' : 'Move items up or down to customize your dashboard'}
          maxWidthClass="max-w-md"
        >
          <div className="space-y-2 text-xs">
            <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1 select-none">
              {orderedMenu.map((item, index) => (
                <div
                  key={item.id}
                  data-reorder-idx={index}
                  draggable
                  onDragStart={() => setDragIndex(index)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragIndex === null || dragIndex === index) return;
                    const next = [...orderedMenu];
                    const [moved] = next.splice(dragIndex, 1);
                    next.splice(index, 0, moved);
                    setDragIndex(index);
                    setOrderedMenu(next);
                    saveTeacherMenuOrder(next);
                  }}
                  onDragEnd={() => setDragIndex(null)}
                  onTouchStart={() => setDragIndex(index)}
                  onTouchMove={(e) => {
                    if (dragIndex === null) return;
                    const touch = e.touches[0];
                    const el = document.elementFromPoint(touch.clientX, touch.clientY)?.closest('[data-reorder-idx]');
                    const targetAttr = el?.getAttribute('data-reorder-idx');
                    if (targetAttr === null || targetAttr === undefined) return;
                    const targetIdx = Number(targetAttr);
                    if (Number.isNaN(targetIdx) || targetIdx === dragIndex) return;
                    const next = [...orderedMenu];
                    const [moved] = next.splice(dragIndex, 1);
                    next.splice(targetIdx, 0, moved);
                    setDragIndex(targetIdx);
                    setOrderedMenu(next);
                    saveTeacherMenuOrder(next);
                  }}
                  onTouchEnd={() => setDragIndex(null)}
                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 touch-none cursor-grab active:cursor-grabbing transition ${
                    dragIndex === index
                      ? 'bg-emerald-100 border-[#0B4D2C] shadow-sm scale-[1.01]'
                      : 'bg-[#F3F7F5] border-emerald-100'
                  }`}
                >
                  <span className="font-bold text-slate-900 truncate">
                    {index + 1}. {isBangla ? item.titleBn : item.titleEn}
                  </span>

                </div>
              ))}
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-emerald-100">
              <button
                type="button"
                onClick={() => {
                  resetTeacherMenuOrder();
                  setOrderedMenu(getOrderedTeacherMenu());
                }}
                className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold hover:bg-slate-200 cursor-pointer"
              >
                {isBangla ? 'আগের মতো করুন' : 'Reset Default'}
              </button>
              <button
                type="button"
                onClick={() => setShowOrderModal(false)}
                className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] cursor-pointer"
              >
                {isBangla ? 'সম্পন্ন' : 'Done'}
              </button>
            </div>
          </div>
        </AppModal>
      )}
    </div>
  );
}