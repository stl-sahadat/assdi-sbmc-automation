export interface TeacherMenuBoxItem {
  id: string;
  href: string;
  titleBn: string;
  titleEn: string;
}

export const DEFAULT_TEACHER_MENU_ITEMS: TeacherMenuBoxItem[] = [
  { id: 'classes', href: '/teacher/classes', titleBn: 'আমার ক্লাস ও শিক্ষার্থীরা', titleEn: 'Classes & Students' },
  { id: 'attendance', href: '/teacher/attendance', titleBn: 'ক্লাস হাজিরা ও কিউআর', titleEn: 'Attendance & QR' },
  { id: 'understanding', href: '/teacher/understanding', titleBn: 'পাঠ বোঝার হার ও ফিডব্যাক', titleEn: 'Understanding & Feedback' },
  { id: 'questions', href: '/teacher/questions', titleBn: 'শিক্ষার্থীর প্রশ্ন ও সহায়তা', titleEn: 'Student Questions' },
  { id: 'materials', href: '/teacher/materials', titleBn: 'পড়াশোনার উপকরণ', titleEn: 'Study Materials' },
  { id: 'assignments', href: '/teacher/assignments', titleBn: 'অ্যাসাইনমেন্ট', titleEn: 'Assignments' },
  { id: 'examinations', href: '/teacher/examinations', titleBn: 'পরীক্ষা, প্রশ্নপত্র ও নম্বর', titleEn: 'Exams & Results' },
  { id: 'notices', href: '/teacher/notices', titleBn: 'জরুরি নোটিশ ও বার্তা', titleEn: 'Important Notices' },
];

export const TEACHER_MENU_ORDER_KEY = 'sbmc_teacher_menu_order_v1';
export const TEACHER_MENU_EVENT = 'sbmc-teacher-menu-order-changed';

export function getOrderedTeacherMenu(): TeacherMenuBoxItem[] {
  if (typeof window === 'undefined') return DEFAULT_TEACHER_MENU_ITEMS;
  try {
    const raw = window.localStorage.getItem(TEACHER_MENU_ORDER_KEY);
    if (!raw) return DEFAULT_TEACHER_MENU_ITEMS;
    const ids: string[] = JSON.parse(raw);
    if (!Array.isArray(ids)) return DEFAULT_TEACHER_MENU_ITEMS;
    const byId = new Map(DEFAULT_TEACHER_MENU_ITEMS.map((item) => [item.id, item]));
    const ordered: TeacherMenuBoxItem[] = [];
    for (const id of ids) {
      const found = byId.get(id);
      if (found) {
        ordered.push(found);
        byId.delete(id);
      }
    }
    for (const rest of byId.values()) ordered.push(rest);
    return ordered;
  } catch {
    return DEFAULT_TEACHER_MENU_ITEMS;
  }
}

export function saveTeacherMenuOrder(items: TeacherMenuBoxItem[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TEACHER_MENU_ORDER_KEY, JSON.stringify(items.map((x) => x.id)));
    window.dispatchEvent(new Event(TEACHER_MENU_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function resetTeacherMenuOrder() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TEACHER_MENU_ORDER_KEY);
    window.dispatchEvent(new Event(TEACHER_MENU_EVENT));
  } catch {
    // Ignore storage errors
  }
}
