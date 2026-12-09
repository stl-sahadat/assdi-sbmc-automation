'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ResidentialNavTabs } from '@/components/residential/ResidentialNavTabs';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { FileDownloadMenu } from '@/components/ui/FileDownloadMenu';
import { AppModal } from '@/components/ui/AppModal';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

interface SeatCardModalState {
  seat: any;
  room: any;
  building: any;
}

function matchesStudentGroup(st: any, filterKey: string): boolean {
  if (!filterKey || filterKey === 'ALL') return true;
  if (filterKey.startsWith('ROLL_')) {
    return st.rollBatch === filterKey.replace('ROLL_', '');
  }
  if (filterKey === 'CREATIVE_A' || filterKey === 'CREATIVE_B' || filterKey === 'BUSINESS') {
    return st.trackGroup === filterKey;
  }
  return st.batchId === filterKey;
}

function buildTrackDisplay(track?: string | null): string {
  if (track === 'CREATIVE_A') return 'Creative A';
  if (track === 'CREATIVE_B') return 'Creative B';
  if (track === 'BUSINESS') return 'Business';
  return '';
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Performs Front <-> Back, 2nd <-> 2nd-to-Last, and Middle <-> Middle row lottery rotation
 * while shuffling seats inside each row.
 */
function runLotteryOnSeats(
  currentSeats: Record<string, string>,
  seatCount: number
): Record<string, string> {
  const colsPerRow = seatCount <= 30 ? 4 : 8;
  const totalRows = Math.max(1, Math.ceil(seatCount / colsPerRow));

  // Collect ordered row arrays of active slot codes and current rolls per row
  const rowSlots: string[][] = [];
  const rowRolls: string[][] = [];
  for (let rIdx = 0; rIdx < totalRows; rIdx++) {
    const letter = String.fromCharCode(65 + rIdx);
    const codes: string[] = [];
    const rolls: string[] = [];
    for (let cIdx = 0; cIdx < colsPerRow; cIdx++) {
      const seatIndex = rIdx * colsPerRow + cIdx + 1;
      if (seatIndex <= seatCount) {
        const code = `${letter}${cIdx + 1}`;
        codes.push(code);
        const val = String(currentSeats[code] || '').trim();
        if (val) rolls.push(val);
      }
    }
    rowSlots.push(codes);
    rowRolls.push(rolls);
  }

  // Mirror rows: Front <-> Back, 2nd <-> 2nd-last, Middle shuffled among middle
  const mirroredRolls: string[][] = new Array(totalRows).fill(null).map(() => []);
  const half = Math.floor(totalRows / 2);
  for (let i = 0; i < half; i++) {
    const opp = totalRows - 1 - i;
    mirroredRolls[i] = shuffleArray(rowRolls[opp]);
    mirroredRolls[opp] = shuffleArray(rowRolls[i]);
  }
  if (totalRows % 2 === 1) {
    const mid = half;
    mirroredRolls[mid] = shuffleArray(rowRolls[mid]);
  }

  // If 4+ rows exist, also ensure middle rows exchange among themselves if > 2 rows in middle
  if (totalRows >= 5) {
    const midStart = 2;
    const midEnd = totalRows - 3;
    if (midEnd > midStart) {
      const midSlice = mirroredRolls.slice(midStart, midEnd + 1);
      const shuffledMid = shuffleArray(midSlice);
      for (let i = midStart; i <= midEnd; i++) {
        mirroredRolls[i] = shuffledMid[i - midStart];
      }
    }
  }

  // Re-place rolls cleanly across row slots starting from slot 1 in each row
  const nextSeats: Record<string, string> = {};
  for (let rIdx = 0; rIdx < totalRows; rIdx++) {
    const codes = rowSlots[rIdx];
    const rolls = mirroredRolls[rIdx];
    for (let cIdx = 0; cIdx < rolls.length && cIdx < codes.length; cIdx++) {
      nextSeats[codes[cIdx]] = rolls[cIdx];
    }
  }
  return nextSeats;
}

export default function ResidentialPortalPage() {
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // View toggle: Main Seating Workspace vs Seat History (with expandable arrow batches)
  const [showSeatHistory, setShowSeatHistory] = useState(false);
  const [expandedPlanKeys, setExpandedPlanKeys] = useState<Record<string, boolean>>({});

  // Classroom / Batch Dynamic Seat Grid (<=30: 2|aisle|2, >30: 2|aisle|4|aisle|2)
  const [classroomDraft, setClassroomDraft] = useState<Record<string, string>>({});
  const [classroomBatchFilter, setClassroomBatchFilter] = useState('ALL');
  const [classroomSeatCount, setClassroomSeatCount] = useState<number>(30);

  // Auto-Assign Batch Filter & Search
  const [autoBatchFilter, setAutoBatchFilter] = useState('ALL');
  const [seatSearch, setSeatSearch] = useState('');

  // Selected Group Card in "সিট বরাদ্দ" + Roll Search + Roll Student Pop-Up
  const [selectedGroupCard, setSelectedGroupCard] = useState<{ key: string; title: string } | null>(null);
  const [groupRollSearch, setGroupRollSearch] = useState('');
  const [groupViewMode, setGroupViewMode] = useState<'grid' | 'table'>('grid');
  const [rollDetailStudent, setRollDetailStudent] = useState<any>(null);
  const seatCountInputRef = useRef<HTMLInputElement | null>(null);

  // Drag & Drop state for Hostel Big Rooms
  const [dragPayload, setDragPayload] = useState<{ roomId: string; seatId: string; seatNumber: string } | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<string | null>(null);

  // Quick Seat Click Modal + Mobile Slot Move
  const [activeSeatModal, setActiveSeatModal] = useState<SeatCardModalState | null>(null);
  const [modalStudentId, setModalStudentId] = useState('');
  const [modalTargetSeatId, setModalTargetSeatId] = useState('');
  const [modalMoveSlotCode, setModalMoveSlotCode] = useState('');
  const [modalReason, setModalReason] = useState('');
  const [seatIssueTitle, setSeatIssueTitle] = useState('');
  const [seatIssueDesc, setSeatIssueDesc] = useState('');
  const [seatIssuePriority, setSeatIssuePriority] = useState('NORMAL');
  const [reportingSeatIssue, setReportingSeatIssue] = useState(false);

  // Mobile Transfer History Modal
  const [selectedTransfer, setSelectedTransfer] = useState<any>(null);

  // Create Building modal
  const [showBuildingModal, setShowBuildingModal] = useState(false);
  const [bldName, setBldName] = useState('');
  const [bldCode, setBldCode] = useState('');
  const [bldFloors, setBldFloors] = useState('3');
  const [bldWarden, setBldWarden] = useState('');

  // Create Room & Batch Auto-Assign Modal (single-step room creation + batch placement)
  const [showRoomModal, setShowRoomModal] = useState(false);
  const [roomFloorId, setRoomFloorId] = useState('');
  const [roomFloorNum, setRoomFloorNum] = useState('1');
  const [roomNum, setRoomNum] = useState('');
  const [roomCap, setRoomCap] = useState('24');
  const [roomBatchFilter, setRoomBatchFilter] = useState('ALL');
  const [roomBatchNote, setRoomBatchNote] = useState('');

  // Unified ConfirmActionModal state
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'save_classroom_seats' }
    | { type: 'clear_classroom_seats' }
    | { type: 'lottery_classroom' }
    | { type: 'lottery_saved_plan'; plan: any }
    | { type: 'delete_saved_plan'; batchKey: string; title: string }
    | { type: 'create_building' }
    | { type: 'create_room' }
    | { type: 'clear_all_hostel' }
    | { type: 'assign_seat'; studentId: string; seatId: string; reason: string }
    | { type: 'auto_assign'; roomId?: string; roomLabel?: string; batchFilter?: string }
    | { type: 'move_seat_slot'; roomId: string; sourceSeatId: string; oldCode: string; targetSlotCode: string }
    | { type: 'vacate_seat'; seatId: string; seatLabel: string }
    | { type: 'toggle_seat_status'; seatId: string; nextStatus: string; seatLabel: string }
    | { type: 'delete_room'; roomId: string; roomLabel: string }
    | { type: 'delete_building'; buildingId: string; buildingName: string }
    | null
  >(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/residential', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setData(json);
        if (json.classroomSeats && typeof json.classroomSeats === 'object') {
          setClassroomDraft(json.classroomSeats);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Mouse-wheel scroll lock & increment/decrement on Seat Count input (passive: false prevents page scroll)
  useEffect(() => {
    const el = seatCountInputRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const step = e.deltaY < 0 ? 1 : -1;
      setClassroomSeatCount((prev) => Math.min(96, Math.max(1, prev + step)));
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [showSeatHistory, loading]);

  const buildings = useMemo(() => data?.buildings || [], [data]);
  const students = useMemo(() => data?.students || [], [data]);
  const transfers = useMemo(() => data?.transfers || [], [data]);
  const savedPlans = useMemo(() => data?.classroomPlans || {}, [data]);
  const savedPlansList = useMemo(() => Object.values(savedPlans) as any[], [savedPlans]);

  const batchGroupOptions = useMemo(() => {
    const cycleLabel = data?.activeCycleLabel || '39-41';
    const rollSet = new Set<string>(['39', '40', '41']);
    for (const st of students) {
      if (st.rollBatch) rollSet.add(String(st.rollBatch));
    }
    const sortedRolls = Array.from(rollSet).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return [
      { value: 'ALL', label: isBangla ? 'সকল শিক্ষার্থী' : 'All Students' },
      ...sortedRolls.map((r) => ({ value: `ROLL_${r}`, label: `SBMC ${r}` })),
      { value: 'CREATIVE_A', label: `Creative A (${cycleLabel})` },
      { value: 'CREATIVE_B', label: `Creative B (${cycleLabel})` },
      { value: 'BUSINESS', label: `Business (${cycleLabel})` },
    ];
  }, [students, data?.activeCycleLabel, isBangla]);

  const unassignedStudents = useMemo(
    () => students.filter((st: any) => !st.seatId),
    [students]
  );

  const filteredUnassignedForAuto = useMemo(
    () => unassignedStudents.filter((st: any) => matchesStudentGroup(st, autoBatchFilter)),
    [unassignedStudents, autoBatchFilter]
  );

  const floorOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string }> = [];
    for (const b of buildings) {
      for (const fl of b.floors || []) {
        opts.push({ value: fl.id, label: `${b.name} — ${fl.name}` });
      }
    }
    return opts;
  }, [buildings]);

  useEffect(() => {
    if (!roomFloorId && floorOptions[0]) setRoomFloorId(floorOptions[0].value);
  }, [floorOptions, roomFloorId]);

  const availableSeats = useMemo(() => {
    const list: Array<{ value: string; label: string }> = [];
    for (const b of buildings) {
      for (const fl of b.floors || []) {
        for (const rm of fl.rooms || []) {
          for (const s of rm.seats || []) {
            if (s.status === 'AVAILABLE') {
              list.push({
                value: s.id,
                label: `${b.code} • R-${rm.roomNumber} • ${s.seatNumber}`,
              });
            }
          }
        }
      }
    }
    return list;
  }, [buildings]);

  const handleBatchFilterChange = (nextKey: string) => {
    setClassroomBatchFilter(nextKey);
    const matchingCount = students.filter((st: any) => matchesStudentGroup(st, nextKey)).length;
    if (matchingCount > 0 && nextKey !== 'ALL') {
      setClassroomSeatCount(matchingCount);
    }
    // Load existing saved plan if one exists for this batch
    if (savedPlans[nextKey]?.seats) {
      setClassroomDraft(savedPlans[nextKey].seats);
      if (savedPlans[nextKey].seatCount) {
        setClassroomSeatCount(Number(savedPlans[nextKey].seatCount));
      }
    }
  };

  const executeConfirmed = async () => {
    if (!confirmAction) return;
    setSubmitting(true);
    try {
      let payload: any = null;
      if (confirmAction.type === 'save_classroom_seats') {
        const chosenOpt = batchGroupOptions.find((o) => o.value === classroomBatchFilter);
        payload = {
          action: 'save_classroom_seats',
          batchKey: classroomBatchFilter,
          title: chosenOpt?.label || classroomBatchFilter,
          seatCount: classroomSeatCount,
          seats: classroomDraft,
        };
      } else if (confirmAction.type === 'clear_classroom_seats') {
        payload = {
          action: 'save_classroom_seats',
          batchKey: classroomBatchFilter,
          seatCount: classroomSeatCount,
          seats: {},
        };
      } else if (confirmAction.type === 'lottery_classroom') {
        const nextSeats = runLotteryOnSeats(classroomDraft, classroomSeatCount);
        setClassroomDraft(nextSeats);
        const chosenOpt = batchGroupOptions.find((o) => o.value === classroomBatchFilter);
        payload = {
          action: 'save_classroom_seats',
          batchKey: classroomBatchFilter,
          title: chosenOpt?.label || classroomBatchFilter,
          seatCount: classroomSeatCount,
          seats: nextSeats,
        };
      } else if (confirmAction.type === 'lottery_saved_plan') {
        const p = confirmAction.plan;
        const rotated = runLotteryOnSeats(p.seats || {}, Number(p.seatCount || 30));
        payload = {
          action: 'save_classroom_seats',
          batchKey: p.batchKey,
          title: p.title,
          seatCount: Number(p.seatCount || 30),
          seats: rotated,
        };
      } else if (confirmAction.type === 'delete_saved_plan') {
        payload = { action: 'delete_classroom_plan', batchKey: confirmAction.batchKey };
      } else if (confirmAction.type === 'create_building') {
        payload = {
          action: 'create_building',
          name: bldName.trim(),
          code: bldCode.trim(),
          totalFloors: Number(bldFloors || 3),
          wardenName: bldWarden.trim(),
        };
      } else if (confirmAction.type === 'create_room') {
        payload = {
          action: 'quick_create_room_with_batch',
          ...(roomFloorId ? { floorId: roomFloorId } : { floorNumber: Number(roomFloorNum || 1) }),
          roomNumber: roomNum.trim(),
          roomType: 'BIG_HALL',
          batchFilter: roomBatchFilter,
          customBatchNote: roomBatchNote.trim(),
          ...(Number(roomCap) > 0 ? { capacity: Number(roomCap) } : {}),
        };
      } else if (confirmAction.type === 'clear_all_hostel') {
        payload = { action: 'clear_all_hostel_data' };
      } else if (confirmAction.type === 'assign_seat') {
        payload = {
          action: 'assign_seat',
          studentId: confirmAction.studentId,
          seatId: confirmAction.seatId,
          reason: confirmAction.reason,
        };
      } else if (confirmAction.type === 'auto_assign') {
        payload = {
          action: 'auto_assign_seats',
          ...(confirmAction.roomId ? { roomId: confirmAction.roomId } : {}),
          batchFilter: confirmAction.batchFilter || autoBatchFilter,
        };
      } else if (confirmAction.type === 'move_seat_slot') {
        payload = {
          action: 'move_seat_slot',
          roomId: confirmAction.roomId,
          sourceSeatId: confirmAction.sourceSeatId,
          targetSlotCode: confirmAction.targetSlotCode,
        };
      } else if (confirmAction.type === 'vacate_seat') {
        payload = { action: 'vacate_seat', seatId: confirmAction.seatId };
      } else if (confirmAction.type === 'toggle_seat_status') {
        payload = {
          action: 'update_seat_status',
          seatId: confirmAction.seatId,
          status: confirmAction.nextStatus,
        };
      } else if (confirmAction.type === 'delete_room') {
        payload = { action: 'delete_room', roomId: confirmAction.roomId };
      } else if (confirmAction.type === 'delete_building') {
        payload = { action: 'delete_building', buildingId: confirmAction.buildingId };
      }

      const res = await fetch('/api/v1/residential', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'কাজটি সম্পন্ন করা যায়নি।' : 'Action failed.'));
        return;
      }

      if (confirmAction.type === 'save_classroom_seats') {
        setExpandedPlanKeys((prev) => ({ ...prev, [classroomBatchFilter]: true }));
        toast.success(
          isBangla
            ? 'সিট বিন্যাস সংরক্ষিত হয়েছে! নিচে "সংরক্ষিত সিট ও হিস্ট্রি" বা ওপরের "সিট হিস্ট্রি" থেকে তালিকা দেখুন।'
            : 'Seat plan saved to Seat History!'
        );
      } else if (confirmAction.type === 'clear_classroom_seats') {
        setClassroomDraft({});
        toast.success(isBangla ? 'সিটগুলো খালি করা হয়েছে!' : 'Seats cleared!');
      } else if (confirmAction.type === 'lottery_classroom' || confirmAction.type === 'lottery_saved_plan') {
        toast.success(isBangla ? 'লটারির মাধ্যমে সিট এলোমেলো বদলানো ও সংরক্ষণ সম্পন্ন!' : 'Lottery shuffle applied & saved!');
      } else if (confirmAction.type === 'create_building') {
        toast.success(isBangla ? 'নতুন ভবন ও ফ্লোর তৈরি হয়েছে!' : 'Building created!');
        setShowBuildingModal(false);
        setBldName('');
        setBldCode('');
        setBldWarden('');
      } else if (confirmAction.type === 'create_room') {
        const assignedNum = Number(json.assignedCount || 0);
        toast.success(
          isBangla
            ? assignedNum > 0
              ? `রুম তৈরি হয়েছে এবং ${d(assignedNum)} জন শিক্ষার্থী সিটে বরাদ্দ হয়েছেন!`
              : 'নতুন রুম ও সিট তৈরি হয়েছে!'
            : assignedNum > 0
            ? `Room created & ${assignedNum} students assigned!`
            : 'Room & seats created!'
        );
        setShowRoomModal(false);
        setRoomNum('');
        setRoomBatchNote('');
      } else if (confirmAction.type === 'clear_all_hostel') {
        toast.success(isBangla ? 'সব ভবন, রুম ও সিট পরিষ্কার করা হয়েছে!' : 'Cleared all rooms & seats!');
      } else if (confirmAction.type === 'assign_seat') {
        toast.success(isBangla ? 'সিট বরাদ্দ / ট্রান্সফার সম্পন্ন হয়েছে!' : 'Seat allocated!');
        setActiveSeatModal(null);
        setModalStudentId('');
        setModalTargetSeatId('');
        setModalReason('');
      } else if (confirmAction.type === 'auto_assign') {
        toast.success(
          isBangla
            ? `${d(json.assignedCount || 0)} জন শিক্ষার্থীকে কাতার অনুযায়ী অটো সিট বণ্টন করা হয়েছে!`
            : `Auto-assigned ${json.assignedCount || 0} students row-by-row!`
        );
      } else if (confirmAction.type === 'move_seat_slot') {
        toast.success(
          isBangla
            ? `সিট ${confirmAction.oldCode} সরিয়ে ${confirmAction.targetSlotCode} করা হয়েছে!`
            : `Moved seat ${confirmAction.oldCode} to ${confirmAction.targetSlotCode}!`
        );
        setActiveSeatModal(null);
        setModalMoveSlotCode('');
      } else {
        toast.success(isBangla ? 'সফলভাবে সম্পন্ন হয়েছে!' : 'Updated successfully!');
        setActiveSeatModal(null);
      }

      setConfirmAction(null);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const openSeatInspector = (seat: any, room: any, building: any) => {
    setActiveSeatModal({ seat, room, building });
    setModalStudentId('');
    setModalTargetSeatId('');
    setModalMoveSlotCode('');
    setModalReason('');
    setSeatIssueTitle('');
    setSeatIssueDesc('');
    setSeatIssuePriority('NORMAL');
  };

  const handleSeatDrop = async (roomId: string, targetSlotCode: string) => {
    if (!dragPayload || dragPayload.roomId !== roomId || dragPayload.seatNumber === targetSlotCode) {
      setDragPayload(null);
      setDragOverSlot(null);
      return;
    }
    const src = dragPayload;
    setDragPayload(null);
    setDragOverSlot(null);
    setConfirmAction({
      type: 'move_seat_slot',
      roomId,
      sourceSeatId: src.seatId,
      oldCode: src.seatNumber,
      targetSlotCode,
    });
  };

  // Helper to render either <=30 (2|Aisle|2) OR >30 (2|Aisle|4|Aisle|2) Seat Matrix
  const renderDynamicGridMatrix = (
    seatMap: Record<string, string>,
    seatCount: number,
    editable: boolean,
    onChangeCell?: (code: string, val: string) => void
  ) => {
    const studentByRoll = new Map<string, any>();
    for (const st of students) {
      studentByRoll.set(String(st.studentIdNumber || '').trim(), st);
    }

    const colsPerRow = seatCount <= 30 ? 4 : 8;
    const totalRows = Math.max(1, Math.ceil(seatCount / colsPerRow));
    const rows = Array.from({ length: totalRows }, (_, rIdx) => {
      const rowLetter = String.fromCharCode(65 + rIdx);
      return Array.from({ length: colsPerRow }, (__, cIdx) => {
        const seatIndex = rIdx * colsPerRow + cIdx + 1;
        return {
          code: `${rowLetter}${cIdx + 1}`,
          exists: seatIndex <= seatCount,
        };
      });
    });

    const renderCell = (slot: { code: string; exists: boolean }) => {
      if (!slot.exists) {
        return <div key={slot.code} className="min-h-[54px]" />;
      }
      const val = seatMap[slot.code] ?? '';
      const trimmed = val.trim();
      const matched = trimmed ? studentByRoll.get(trimmed) : null;

      if (!editable && trimmed) {
        return (
          <button
            key={slot.code}
            type="button"
            onClick={() =>
              setRollDetailStudent(
                matched || {
                  studentIdNumber: trimmed,
                  user: { fullName: isBangla ? 'শিক্ষার্থী' : 'Student' },
                }
              )
            }
            title={
              matched
                ? `${slot.code} • ${matched.user?.fullName || ''} (${matched.batchName || ''})`
                : `${slot.code} • ${trimmed}`
            }
            className={`border-2 rounded-lg p-1.5 flex flex-col items-center justify-center transition min-h-[54px] cursor-pointer hover:ring-2 hover:ring-[#0B4D2C]/50 ${
              matched
                ? 'border-[#0B4D2C] bg-emerald-50/75 dark:bg-emerald-950/50'
                : 'border-emerald-500/80 bg-white dark:bg-slate-900'
            }`}
          >
            <span className="text-[9.5px] font-bold text-slate-400 leading-none mb-1 select-none">
              {slot.code}
            </span>
            <span className="font-mono font-black text-xs text-[#0B4D2C] dark:text-emerald-300 underline decoration-emerald-300/80 underline-offset-2">
              {trimmed}
            </span>
          </button>
        );
      }

      return (
        <div
          key={slot.code}
          title={
            matched
              ? `${slot.code} • ${matched.user?.fullName || ''} (${matched.batchName || ''})`
              : `${slot.code} • ${isBangla ? 'রোল নম্বর' : 'Roll'}`
          }
          className={`border-2 rounded-lg p-1.5 flex flex-col items-center justify-center transition min-h-[54px] ${
            trimmed
              ? matched
                ? 'border-[#0B4D2C] bg-emerald-50/75 dark:bg-emerald-950/50'
                : 'border-emerald-500/80 bg-white dark:bg-slate-900'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus-within:border-[#0B4D2C]'
          }`}
        >
          <button
            type="button"
            disabled={!matched}
            onClick={() => matched && setRollDetailStudent(matched)}
            className={`text-[9.5px] font-bold leading-none mb-1 select-none ${
              matched ? 'text-[#0B4D2C] hover:underline cursor-pointer' : 'text-slate-400 cursor-default'
            }`}
          >
            {slot.code}
          </button>
          {editable ? (
            <input
              type="text"
              value={val}
              onChange={(e) => onChangeCell && onChangeCell(slot.code, e.target.value)}
              placeholder={isBangla ? 'রোল' : 'Roll'}
              aria-label={`Seat ${slot.code} Roll`}
              className="w-full text-center font-mono font-black text-xs text-slate-900 dark:text-white bg-transparent outline-none placeholder:text-slate-300 placeholder:font-sans placeholder:font-normal"
            />
          ) : (
            <span className="font-mono font-black text-xs text-slate-300 dark:text-slate-600">—</span>
          )}
        </div>
      );
    };

    const gridColsClass =
      colsPerRow === 4
        ? 'grid-cols-[repeat(2,minmax(68px,1fr))_26px_repeat(2,minmax(68px,1fr))] max-w-md mx-auto'
        : 'grid-cols-[repeat(2,minmax(64px,1fr))_22px_repeat(4,minmax(64px,1fr))_22px_repeat(2,minmax(64px,1fr))]';

    return (
      <div className="overflow-x-auto pb-1">
        <div
          className={`${colsPerRow === 4 ? 'min-w-[340px] max-w-md mx-auto' : 'min-w-[660px]'} rounded-2xl border-2 border-[#0B4D2C] dark:border-emerald-500/70 bg-emerald-50/15 dark:bg-slate-900/50 p-3 sm:p-4 space-y-2`}
        >
          <div className="text-center pb-2 border-b border-dashed border-[#0B4D2C]/30">
            <span className="px-4 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-[#0B4D2C]/35 text-[11px] font-bold text-[#0B4D2C] dark:text-emerald-300">
              {colsPerRow === 4
                ? isBangla ? 'সামনের দিক (বামে ২ | রাস্তা | ডানে ২)' : 'Front (2 | Aisle | 2)'
                : isBangla ? 'সামনের দিক (বামে ২ | রাস্তা | মাঝে ৪ | রাস্তা | ডানে ২)' : 'Front (2 | Aisle | 4 | Aisle | 2)'}
            </span>
          </div>

          {rows.map((rowSlots, rIdx) => (
            <div key={rIdx} className={`grid ${gridColsClass} items-stretch gap-1.5`}>
              {renderCell(rowSlots[0])}
              {renderCell(rowSlots[1])}
              <div className="flex items-center justify-center">
                <div className="w-px h-full border-l-2 border-dashed border-[#0B4D2C]/25" />
              </div>
              {colsPerRow === 4 ? (
                <>
                  {renderCell(rowSlots[2])}
                  {renderCell(rowSlots[3])}
                </>
              ) : (
                <>
                  {renderCell(rowSlots[2])}
                  {renderCell(rowSlots[3])}
                  {renderCell(rowSlots[4])}
                  {renderCell(rowSlots[5])}
                  <div className="flex items-center justify-center">
                    <div className="w-px h-full border-l-2 border-dashed border-[#0B4D2C]/25" />
                  </div>
                  {renderCell(rowSlots[6])}
                  {renderCell(rowSlots[7])}
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderClassroomGridSection = () => {
    const batchEligible = students.filter((st: any) => matchesStudentGroup(st, classroomBatchFilter));
    const colsPerRow = classroomSeatCount <= 30 ? 4 : 8;
    const totalRows = Math.max(1, Math.ceil(classroomSeatCount / colsPerRow));

    // Active valid slot codes in exact row-by-row order (First Row 1..N -> Second Row 1..N ...)
    const orderedActiveCodes: string[] = [];
    for (let rIdx = 0; rIdx < totalRows; rIdx++) {
      const letter = String.fromCharCode(65 + rIdx);
      for (let cIdx = 0; cIdx < colsPerRow; cIdx++) {
        if (rIdx * colsPerRow + cIdx + 1 <= classroomSeatCount) {
          orderedActiveCodes.push(`${letter}${cIdx + 1}`);
        }
      }
    }

    const activeCodeSet = new Set(orderedActiveCodes);
    const filledCount = Object.entries(classroomDraft).filter(
      ([k, v]) => activeCodeSet.has(k) && String(v || '').trim().length > 0
    ).length;
    const emptyCellCount = Math.max(0, classroomSeatCount - filledCount);

    const usedRollSet = new Set(
      orderedActiveCodes.map((k) => String(classroomDraft[k] || '').trim()).filter(Boolean)
    );
    const batchRemainingCount = batchEligible.filter(
      (st: any) => !usedRollSet.has(String(st.studentIdNumber || '').trim())
    ).length;

    const handleAutoFillRowByRow = () => {
      const remaining = batchEligible.filter(
        (st: any) => !usedRollSet.has(String(st.studentIdNumber || '').trim())
      );
      if (remaining.length === 0) {
        toast.error(isBangla ? 'এই ব্যাচে বসানোর মতো কোনো শিক্ষার্থী বাকি নেই।' : 'No unassigned students remaining.');
        return;
      }
      const nextDraft: Record<string, string> = {};
      for (const code of orderedActiveCodes) {
        if (String(classroomDraft[code] || '').trim()) {
          nextDraft[code] = String(classroomDraft[code]).trim();
        }
      }
      let idx = 0;
      for (const code of orderedActiveCodes) {
        if (!nextDraft[code] && idx < remaining.length) {
          nextDraft[code] = String(remaining[idx].studentIdNumber || '').trim();
          idx += 1;
        }
      }
      setClassroomDraft(nextDraft);
      toast.success(
        isBangla
          ? `প্রথম কাতার থেকে সিরিয়াল অনুযায়ী ${d(idx)}টি সিটে রোল বসানো হয়েছে`
          : `Auto-filled ${idx} seats row-by-row`
      );
    };

    return (
      <div className="rounded-[26px] border-2 border-[#0B4D2C]/70 dark:border-emerald-500/50 bg-white/95 dark:bg-slate-950/80 p-4 sm:p-5 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              {isBangla ? 'ক্লাসরুম ও সিট বিন্যাস' : 'Classroom Seating Grid'}
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B4D2C] font-bold font-numeric">
              {isBangla
                ? `সিট: ${d(classroomSeatCount)} | বসানো: ${d(filledCount)} | খালি: ${d(emptyCellCount)}`
                : `${filledCount}/${classroomSeatCount} filled`}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-bold font-numeric">
              {isBangla ? `সিট বাকি: ${d(batchRemainingCount)} জন` : `Remaining: ${batchRemainingCount}`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-44">
              <BrandedSelect
                ariaLabel="Classroom Batch Filter"
                value={classroomBatchFilter}
                onChange={handleBatchFilterChange}
                options={batchGroupOptions}
              />
            </div>

            {/* Mouse-Wheel Locked Seat Count Input (<=30: 2|aisle|2, >30: 2|aisle|4|aisle|2) */}
            <div
              title={
                isBangla
                  ? 'এখানে মাউস রেখে চাকা ঘোরালে (স্ক্রল করলে) পেজ স্থির থাকবে এবং সিট সংখ্যা বাড়বে/কমবে'
                  : 'Scroll wheel over input to increment/decrement seat count'
              }
              className="flex items-center gap-1.5 bg-emerald-50/70 border border-emerald-200 hover:border-[#0B4D2C] rounded-xl px-2.5 py-1 transition"
            >
              <span className="font-bold text-[#0B4D2C]">{isBangla ? 'সিট সংখ্যা:' : 'Seats:'}</span>
              <input
                ref={seatCountInputRef}
                type="number"
                min={1}
                max={96}
                value={classroomSeatCount}
                onChange={(e) => setClassroomSeatCount(Math.min(96, Math.max(1, Number(e.target.value || 1))))}
                className="w-16 text-center font-mono font-bold bg-white dark:bg-slate-900 rounded-lg border border-emerald-300 focus:border-[#0B4D2C] py-1 outline-none cursor-ns-resize"
              />
            </div>

            <button
              type="button"
              onClick={handleAutoFillRowByRow}
              className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
            >
              {isBangla ? 'অটো রোল বসাও' : 'Auto Fill'}
            </button>

            <button
              type="button"
              disabled={filledCount === 0}
              onClick={() => setConfirmAction({ type: 'lottery_classroom' })}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-45"
            >
              {isBangla ? 'লটারি' : 'Lottery'}
            </button>

            <button
              type="button"
              disabled={filledCount === 0}
              onClick={() => setConfirmAction({ type: 'clear_classroom_seats' })}
              className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold cursor-pointer disabled:opacity-45"
            >
              {isBangla ? 'খালি' : 'Clear'}
            </button>

            <button
              type="button"
              onClick={() => setConfirmAction({ type: 'save_classroom_seats' })}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer shadow-xs"
            >
              {isBangla ? 'সংরক্ষণ করুন' : 'Save'}
            </button>

            {savedPlansList.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (savedPlans[classroomBatchFilter]) {
                    setExpandedPlanKeys((prev) => ({ ...prev, [classroomBatchFilter]: true }));
                  } else if (savedPlansList[0]?.batchKey) {
                    setExpandedPlanKeys((prev) => ({ ...prev, [savedPlansList[0].batchKey]: true }));
                  }
                  setShowSeatHistory(true);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-300 hover:border-[#0B4D2C] text-[#0B4D2C] font-bold cursor-pointer"
              >
                {isBangla ? `হিস্ট্রি দেখুন (${d(savedPlansList.length)}) →` : `View History (${savedPlansList.length}) →`}
              </button>
            )}

            <FileDownloadMenu
              isBangla={isBangla}
              buildUrl={(fmt) =>
                `/api/v1/residential?export=${fmt}&report=classroom&batchKey=${encodeURIComponent(classroomBatchFilter)}&seatCount=${classroomSeatCount}`
              }
              buildCsvUrl={() =>
                `/api/v1/residential?export=csv&report=classroom&batchKey=${encodeURIComponent(classroomBatchFilter)}&seatCount=${classroomSeatCount}`
              }
            />
          </div>
        </div>

        {renderDynamicGridMatrix(classroomDraft, classroomSeatCount, true, (code, val) =>
          setClassroomDraft((prev) => ({ ...prev, [code]: val }))
        )}

        {/* Inline Saved Plans Quick Strip right under Classroom Grid */}
        {savedPlansList.length > 0 && (
          <div className="pt-3 border-t border-emerald-100/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-600 dark:text-slate-300">
                {isBangla ? 'সংরক্ষিত ব্যাচ তালিকা:' : 'Saved Batch Charts:'}
              </span>
              {savedPlansList.map((plan: any) => {
                const count = Object.values(plan.seats || {}).filter((v: any) => String(v || '').trim()).length;
                return (
                  <button
                    key={plan.batchKey}
                    type="button"
                    onClick={() => {
                      setExpandedPlanKeys((prev) => ({ ...prev, [plan.batchKey]: true }));
                      setShowSeatHistory(true);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`px-3 py-1 rounded-full font-bold border transition cursor-pointer ${
                      classroomBatchFilter === plan.batchKey
                        ? 'bg-[#0B4D2C] text-white border-[#0B4D2C]'
                        : 'bg-emerald-50 text-[#0B4D2C] border-emerald-200 hover:border-[#0B4D2C]'
                    }`}
                  >
                    {plan.title} ({d(count)} {isBangla ? 'জন' : 'seats'}) →
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-slate-500">
              {isBangla
                ? 'টিপস: এটি ক্লাসরুম আসন বিন্যাস। স্থায়ী রুম ও ব্যাচ ভিত্তিক টেবিল-সিট দিতে ওপরের "+ রুম ও ব্যাচ যুক্ত করুন" ব্যবহার করুন।'
                : 'Tip: Use "+ Add Room & Batch" above to assign permanent room tables & seats.'}
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <DashboardShell>
      <div className="space-y-5">
        <ResidentialNavTabs
          summary={data?.summary}
          clearanceEnabled={data?.clearanceEnabled}
          reportType="seats"
          onOpenSeatHistory={() => setShowSeatHistory((prev) => !prev)}
          seatHistoryActive={showSeatHistory}
          savedPlansCount={savedPlansList.length}
          onOpenUnassigned={() => {
            setShowSeatHistory(false);
            setSelectedGroupCard({
              key: 'UNASSIGNED',
              title: isBangla ? 'সিট দেওয়া হয়নি' : 'Unassigned Students',
            });
          }}
        />

        {/* Dedicated Arrow-Expandable SEAT HISTORY View (when top "সিট হিস্ট্রি" KPI button clicked) */}
        {showSeatHistory ? (
          <div className="glass-3d-bento rounded-[26px] p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100/80 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  {isBangla ? 'সিট হিস্ট্রি ও ব্যাচভিত্তিক সংরক্ষিত সিট ডিজাইন' : 'Seat History & Batch Seating Plans'}
                </h2>
                <p className="text-xs text-slate-500">
                  {isBangla
                    ? 'যেকোনো ব্যাচের অ্যারো চিহ্নে ক্লিক করলে সেই ব্যাচের পূর্ণ সিট ম্যাপ, রোল ও লটারি অপশন দেখা যাবে'
                    : 'Click any batch arrow to expand its complete seat map, roll numbers, and lottery controls'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSeatHistory(false)}
                className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-emerald-200 text-[#0B4D2C] dark:text-emerald-300 text-xs font-bold cursor-pointer"
              >
                {isBangla ? '← ফিরে যান' : '← Back'}
              </button>
            </div>

            {/* Expandable Arrow Batch List */}
            {savedPlansList.length === 0 ? (
              <div className="p-8 rounded-2xl glass-emerald-card-subtle text-center text-xs text-slate-500">
                {isBangla
                  ? 'এখনো কোনো ব্যাচের সিট সংরক্ষণ করা হয়নি। নিচে ক্লাসরুম ও সিট বিন্যাস থেকে ব্যাচ বেছে সংরক্ষণ করুন।'
                  : 'No batch seat plans saved yet.'}
              </div>
            ) : (
              <div className="space-y-3">
                {savedPlansList.map((plan: any) => {
                  const isOpen = Boolean(expandedPlanKeys[plan.batchKey]);
                  const filledInPlan = Object.values(plan.seats || {}).filter((v: any) => String(v || '').trim()).length;
                  return (
                    <div
                      key={plan.batchKey}
                      className="rounded-2xl border-2 border-emerald-200/80 bg-white/85 dark:bg-slate-900/70 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedPlanKeys((prev) => ({ ...prev, [plan.batchKey]: !prev[plan.batchKey] }))
                        }
                        className="w-full p-4 flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer hover:bg-emerald-50/50 transition"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-7 h-7 rounded-lg bg-[#0B4D2C] text-white flex items-center justify-center text-xs font-black">
                            {isOpen ? '▼' : '▶'}
                          </span>
                          <div>
                            <div className="text-sm font-black text-slate-900 dark:text-white">{plan.title}</div>
                            <div className="text-[11px] text-slate-500 font-numeric">
                              {isBangla
                                ? `মোট সিট: ${d(plan.seatCount)} | বসানো: ${d(filledInPlan)} | হালনাগাদ: ${d(String(plan.updatedAt || '').slice(0, 10))}`
                                : `Seats: ${plan.seatCount} | Filled: ${filledInPlan}`}
                            </div>
                          </div>
                        </div>

                        <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B4D2C] text-[11px] font-bold">
                          {isOpen
                            ? isBangla ? 'বন্ধ করুন' : 'Hide Design'
                            : isBangla ? 'ফুল সিট ডিজাইন দেখুন' : 'View Full Design'}
                        </span>
                      </button>

                      {isOpen && (
                        <div className="p-4 pt-2 border-t border-emerald-100 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => setConfirmAction({ type: 'lottery_saved_plan', plan })}
                                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                              >
                                {isBangla ? 'লটারি দিয়ে বদলান' : 'Lottery Shuffle'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setClassroomBatchFilter(plan.batchKey);
                                  setClassroomSeatCount(Number(plan.seatCount || 30));
                                  setClassroomDraft(plan.seats || {});
                                  setShowSeatHistory(false);
                                  toast.success(isBangla ? `${plan.title} এডিটরে লোড হয়েছে` : `Loaded ${plan.title}`);
                                }}
                                className="px-3.5 py-1.5 rounded-xl bg-amber-600 text-white font-bold cursor-pointer"
                              >
                                {isBangla ? 'এডিট করুন' : 'Load to Edit'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({
                                    type: 'delete_saved_plan',
                                    batchKey: plan.batchKey,
                                    title: plan.title,
                                  })
                                }
                                className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold cursor-pointer"
                              >
                                {isBangla ? 'মুছুন' : 'Delete'}
                              </button>
                            </div>
                            <FileDownloadMenu
                              isBangla={isBangla}
                              buildUrl={(fmt) =>
                                `/api/v1/residential?export=${fmt}&report=classroom&batchKey=${encodeURIComponent(plan.batchKey)}&seatCount=${plan.seatCount}`
                              }
                              buildCsvUrl={() =>
                                `/api/v1/residential?export=csv&report=classroom&batchKey=${encodeURIComponent(plan.batchKey)}&seatCount=${plan.seatCount}`
                              }
                            />
                          </div>

                          {renderDynamicGridMatrix(plan.seats || {}, Number(plan.seatCount || 30), false)}

                          {/* Full Student List inside Expanded History Plan */}
                          {(() => {
                            const rollLookup = new Map<string, any>();
                            for (const st of students) {
                              rollLookup.set(String(st.studentIdNumber || '').trim(), st);
                            }
                            const orderedEntries = Object.entries(plan.seats || {})
                              .filter(([, roll]) => String(roll || '').trim().length > 0)
                              .sort(([aCode], [bCode]) => aCode.localeCompare(bCode, undefined, { numeric: true }));
                            if (orderedEntries.length === 0) return null;
                            return (
                              <div className="pt-2 space-y-2">
                                <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                                  {isBangla
                                    ? `সংরক্ষিত শিক্ষার্থীর পূর্ণ তালিকা (${d(orderedEntries.length)} জন)`
                                    : `Saved Student Roll List (${orderedEntries.length})`}
                                </div>
                                <div className="overflow-x-auto rounded-xl border border-emerald-100 max-h-64 overflow-y-auto">
                                  <table className="w-full text-xs text-left">
                                    <thead className="bg-emerald-50/70 text-[#0B4D2C] font-extrabold sticky top-0">
                                      <tr>
                                        <th className="p-2.5">{isBangla ? 'সিট কোড' : 'Seat'}</th>
                                        <th className="p-2.5">{isBangla ? 'রোল' : 'Roll'}</th>
                                        <th className="p-2.5">{isBangla ? 'শিক্ষার্থীর নাম' : 'Name'}</th>
                                        <th className="p-2.5">{isBangla ? 'ব্যাচ ও গ্রুপ' : 'Batch & Track'}</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-emerald-100/70">
                                      {orderedEntries.map(([code, rawRoll]) => {
                                        const rollStr = String(rawRoll || '').trim();
                                        const st = rollLookup.get(rollStr);
                                        return (
                                          <tr
                                            key={code}
                                            onClick={() =>
                                              st && setRollDetailStudent(st)
                                            }
                                            className="hover:bg-emerald-50/40 cursor-pointer"
                                          >
                                            <td className="p-2.5 font-mono font-bold text-slate-600">{code}</td>
                                            <td className="p-2.5 font-mono font-black text-[#0B4D2C] underline decoration-emerald-200">
                                              {rollStr}
                                            </td>
                                            <td className="p-2.5 font-bold text-slate-900">
                                              {st?.user?.fullName || '—'}
                                            </td>
                                            <td className="p-2.5 text-slate-600">
                                              {st?.rollBatch ? `SBMC ${st.rollBatch}` : st?.batchName || '—'}
                                              {buildTrackDisplay(st?.trackGroup)
                                                ? ` · ${buildTrackDisplay(st?.trackGroup)}`
                                                : ''}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Transfer & Vacate Log inside Seat History */}
            {transfers.length > 0 && (
              <div className="pt-3 border-t border-emerald-100 space-y-2.5">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  {isBangla ? 'রুম ও সিট পরিবর্তনের বিস্তারিত লগ' : 'Room & Seat Change History Log'}
                </h3>
                <div className="overflow-x-auto rounded-2xl border border-emerald-100 max-h-72 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-emerald-50/70 text-[#0B4D2C] font-extrabold sticky top-0">
                      <tr>
                        <th className="p-3">{isBangla ? 'রোল' : 'Roll'}</th>
                        <th className="p-3">{isBangla ? 'শিক্ষার্থী' : 'Student'}</th>
                        <th className="p-3">{isBangla ? 'ব্যাচ ও গ্রুপ' : 'Batch'}</th>
                        <th className="p-3">{isBangla ? 'পূর্বের সিট' : 'Previous'}</th>
                        <th className="p-3">{isBangla ? 'নতুন অবস্থা' : 'New Status'}</th>
                        <th className="p-3">{isBangla ? 'কারণ' : 'Reason'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-100/70">
                      {transfers.map((tr: any) => (
                        <tr key={tr.id}>
                          <td className="p-3 font-mono font-bold text-[#0B4D2C]">{tr.studentRoll}</td>
                          <td className="p-3 font-bold text-slate-900">{tr.studentName}</td>
                          <td className="p-3 font-semibold text-slate-700">
                            {tr.rollBatch ? `SBMC ${tr.rollBatch}` : tr.batchName}
                            {buildTrackDisplay(tr.trackGroup) ? ` · ${buildTrackDisplay(tr.trackGroup)}` : ''}
                          </td>
                          <td className="p-3 text-slate-600">{tr.fromSeatLabel}</td>
                          <td className="p-3 font-bold text-[#0B4D2C]">{tr.toSeatLabel}</td>
                          <td className="p-3 text-slate-600">{tr.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Top Setup, Batch Filter, Auto-Distribute & Clear Toolbar */}
            <div className="glass-3d-bento rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowRoomModal(true)}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer shadow-xs"
                >
                  {isBangla ? '+ রুম ও ব্যাচ যুক্ত করুন' : '+ Add Room & Batch'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowBuildingModal(true)}
                  className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-emerald-300 text-[#0B4D2C] dark:text-emerald-300 font-bold cursor-pointer"
                >
                  {isBangla ? '+ ভবন ও ফ্লোর' : '+ Building & Floors'}
                </button>

                <div className="w-44">
                  <BrandedSelect
                    ariaLabel="Auto Assign Batch Filter"
                    value={autoBatchFilter}
                    onChange={setAutoBatchFilter}
                    options={batchGroupOptions}
                  />
                </div>

                <button
                  type="button"
                  disabled={availableSeats.length === 0 || filteredUnassignedForAuto.length === 0}
                  onClick={() => setConfirmAction({ type: 'auto_assign', batchFilter: autoBatchFilter })}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer shadow-xs disabled:opacity-45"
                >
                  {isBangla
                    ? `অটো সিট বণ্টন (${d(filteredUnassignedForAuto.length)} জন | ${d(availableSeats.length)} সিট বাকি)`
                    : `Auto Assign (${filteredUnassignedForAuto.length} left | ${availableSeats.length} free)`}
                </button>

                {buildings.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmAction({ type: 'clear_all_hostel' })}
                    className="px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold cursor-pointer"
                  >
                    {isBangla ? 'সব রুম ও সিট ক্লিয়ার করুন' : 'Clear All Rooms'}
                  </button>
                )}
              </div>

              <input
                type="text"
                value={seatSearch}
                onChange={(e) => setSeatSearch(e.target.value)}
                placeholder={isBangla ? 'সিট, রুম বা রোল নম্বর খুঁজুন...' : 'Search seat, room or roll...'}
                className="w-full sm:w-64 px-3.5 py-2 rounded-xl border border-emerald-200/80 dark:border-slate-700 bg-white/85 dark:bg-slate-900/70 outline-none focus:border-[#0B4D2C]"
              />
            </div>

            {/* Hostel Building & Rooms Section (6-serial/row max 6 rows, clean instant Delete) */}
            <div className="space-y-5">
              {loading ? (
                <div className="glass-3d-bento rounded-[26px] p-10 text-center text-xs text-slate-500">
                  {isBangla ? 'আবাসিক তথ্য লোড হচ্ছে...' : 'Loading hostel rooms...'}
                </div>
              ) : buildings.length === 0 ? (
                <div className="glass-3d-bento rounded-[26px] p-8 text-center space-y-2">
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {isBangla
                      ? 'বর্তমানে কোনো ভবন বা রুম যুক্ত নেই (সম্পূর্ণ পরিষ্কার)। নতুন রুম তৈরি করতে ওপরে "+ নতুন ভবন ও ফ্লোর যোগ" বাটনে ক্লিক করুন অথবা নিচে ক্লাসরুম সিট বিন্যাস ব্যবহার করুন।'
                      : 'All hostel buildings and rooms are clear. Click "+ Add Building & Floors" above or use the Classroom Seating Grid below.'}
                  </p>
                </div>
              ) : (
                buildings.map((b: any) => (
                  <div key={b.id} className="glass-3d-bento rounded-[26px] p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100/80 dark:border-slate-800 pb-3">
                      <div>
                        <h2 className="text-base font-black text-[#0B4D2C] dark:text-emerald-300">
                          {b.name} ({b.code})
                        </h2>
                        {b.wardenName && (
                          <span className="text-[11px] text-slate-500">
                            {isBangla ? `সুপার / ওয়ার্ডেন: ${b.wardenName}` : `Warden: ${b.wardenName}`}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: 'delete_building', buildingId: b.id, buildingName: b.name })}
                        className="px-3 py-1 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold cursor-pointer"
                      >
                        {isBangla ? 'ভবন মুছুন' : 'Delete Building'}
                      </button>
                    </div>

                    {(b.floors || []).flatMap((fl: any) =>
                      (fl.rooms || []).map((rm: any) => ({ ...rm, floorName: fl.name }))
                    ).length === 0 ? (
                      <p className="text-xs text-slate-500 py-4 text-center">
                        {isBangla
                          ? 'এই ভবনে এখনো কোনো রুম তৈরি হয়নি। ওপরের "+ রুম ও সিট যোগ করুন" বাটনে ক্লিক করুন।'
                          : 'No rooms in this building yet.'}
                      </p>
                    ) : (
                      <div className="space-y-4">
                        {(b.floors || [])
                          .flatMap((fl: any) =>
                            (fl.rooms || []).map((rm: any) => ({ ...rm, floorName: fl.name }))
                          )
                          .filter((rm: any) => {
                            const q = seatSearch.trim().toLowerCase();
                            if (!q) return true;
                            if (rm.roomNumber.toLowerCase().includes(q)) return true;
                            return (rm.seats || []).some((s: any) => {
                              const st = s.assignments?.[0]?.student;
                              return (
                                s.seatNumber.toLowerCase().includes(q) ||
                                st?.studentIdNumber?.toLowerCase().includes(q) ||
                                st?.user?.fullName?.toLowerCase().includes(q)
                              );
                            });
                          })
                          .map((rm: any) => {
                            const seats: any[] = rm.seats || [];
                            const occupied = seats.filter((s: any) => s.status === 'ASSIGNED').length;
                            const freeCount = seats.filter((s: any) => s.status === 'AVAILABLE').length;
                            const seatByCode = new Map<string, any>();
                            let maxRowIdx = Math.max(0, Math.ceil(seats.length / 6) - 1);
                            for (const s of seats) {
                              seatByCode.set(s.seatNumber, s);
                              const match = s.seatNumber.match(/^([A-Z])(\d+)$/);
                              if (match) {
                                const idx = match[1].charCodeAt(0) - 65;
                                if (idx > maxRowIdx) maxRowIdx = idx;
                              }
                            }

                            const bigRows = Array.from({ length: Math.min(6, maxRowIdx + 1) }, (_, rIdx) => {
                              const letter = String.fromCharCode(65 + rIdx);
                              return Array.from({ length: 6 }, (__, cIdx) => `${letter}${cIdx + 1}`);
                            });

                            const renderSlot = (slotCode: string) => {
                              const seatObj = seatByCode.get(slotCode);
                              const isDropOver = dragOverSlot === `${rm.id}:${slotCode}`;

                              if (!seatObj) {
                                return (
                                  <div
                                    key={slotCode}
                                    onDragOver={(e) => {
                                      if (dragPayload?.roomId === rm.id) {
                                        e.preventDefault();
                                        setDragOverSlot(`${rm.id}:${slotCode}`);
                                      }
                                    }}
                                    onDragLeave={() => setDragOverSlot(null)}
                                    onDrop={() => handleSeatDrop(rm.id, slotCode)}
                                    className={`min-h-[54px] rounded-lg border border-dashed flex items-center justify-center text-[9.5px] font-bold transition ${
                                      isDropOver
                                        ? 'border-[#0B4D2C] bg-emerald-100/80 text-[#0B4D2C]'
                                        : dragPayload?.roomId === rm.id
                                        ? 'border-emerald-300 bg-emerald-50/35 text-[#0B4D2C]/70'
                                        : 'border-slate-200/70 text-slate-300'
                                    }`}
                                  >
                                    {slotCode}
                                  </div>
                                );
                              }

                              const occupant = seatObj.assignments?.[0]?.student;
                              const isAssigned = seatObj.status === 'ASSIGNED' && Boolean(occupant);
                              const isMaint = seatObj.status === 'MAINTENANCE' || seatObj.status === 'UNUSABLE';
                              const q = seatSearch.trim().toLowerCase();
                              const isHighlighted =
                                q.length > 0 &&
                                (seatObj.seatNumber.toLowerCase().includes(q) ||
                                  (occupant?.studentIdNumber || '').toLowerCase().includes(q));

                              return (
                                <button
                                  key={seatObj.id}
                                  type="button"
                                  draggable
                                  onDragStart={() =>
                                    setDragPayload({ roomId: rm.id, seatId: seatObj.id, seatNumber: seatObj.seatNumber })
                                  }
                                  onDragEnd={() => {
                                    setDragPayload(null);
                                    setDragOverSlot(null);
                                  }}
                                  onDragOver={(e) => {
                                    if (dragPayload?.roomId === rm.id && dragPayload?.seatId !== seatObj.id) {
                                      e.preventDefault();
                                      setDragOverSlot(`${rm.id}:${slotCode}`);
                                    }
                                  }}
                                  onDragLeave={() => setDragOverSlot(null)}
                                  onDrop={() => handleSeatDrop(rm.id, slotCode)}
                                  onClick={() => openSeatInspector(seatObj, rm, b)}
                                  title={
                                    occupant
                                      ? `${seatObj.seatNumber} | রোল: ${occupant.studentIdNumber} | ${occupant.user?.fullName}`
                                      : `${seatObj.seatNumber} | খালি`
                                  }
                                  className={`min-h-[54px] rounded-lg border-2 p-1 flex flex-col items-center justify-between cursor-grab active:cursor-grabbing transition select-none ${
                                    isDropOver ? 'ring-2 ring-sky-500 scale-[1.03]' : ''
                                  } ${isHighlighted ? 'ring-2 ring-amber-400' : ''} ${
                                    isAssigned
                                      ? 'bg-[#0B4D2C] border-[#0B4D2C] text-white'
                                      : isMaint
                                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                                      : 'bg-white dark:bg-slate-900 border-emerald-400 text-slate-900 dark:text-white hover:bg-emerald-50'
                                  }`}
                                >
                                  <span className="font-mono font-black text-[11px] leading-tight truncate max-w-full">
                                    {isAssigned ? occupant.studentIdNumber : isMaint ? (isBangla ? 'বন্ধ' : 'Off') : '—'}
                                  </span>
                                  <span
                                    className={`text-[9px] font-bold px-1.5 rounded ${
                                      isAssigned
                                        ? 'bg-white/20 text-emerald-100'
                                        : 'bg-emerald-50 text-[#0B4D2C]'
                                    }`}
                                  >
                                    {seatObj.seatNumber}
                                  </span>
                                </button>
                              );
                            };

                            return (
                              <div
                                key={rm.id}
                                className="rounded-2xl glass-emerald-card-subtle border-2 border-emerald-300/80 p-4 space-y-3 text-xs"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-black text-slate-900 dark:text-white">
                                      {isBangla ? `রুম ${rm.roomNumber}` : `Room ${rm.roomNumber}`}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-[10.5px] font-bold text-slate-600">
                                      {rm.floorName}
                                    </span>
                                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#0B4D2C] font-bold font-numeric">
                                      {isBangla
                                        ? `মোট: ${d(rm.capacity)} | বরাদ্দ: ${d(occupied)} | খালি: ${d(freeCount)}`
                                        : `${occupied}/${rm.capacity} (${freeCount} free)`}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2">
                                    {freeCount > 0 && filteredUnassignedForAuto.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setConfirmAction({
                                            type: 'auto_assign',
                                            roomId: rm.id,
                                            roomLabel: `${b.code} • R-${rm.roomNumber}`,
                                            batchFilter: autoBatchFilter,
                                          })
                                        }
                                        className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
                                      >
                                        {isBangla ? 'এই রুমে অটো বসাও' : 'Auto Fill Room'}
                                      </button>
                                    )}
                                    <FileDownloadMenu
                                      isBangla={isBangla}
                                      buildUrl={(fmt) => `/api/v1/residential?export=${fmt}&report=room_grid&roomId=${rm.id}`}
                                      buildCsvUrl={() => `/api/v1/residential?export=csv&report=room_grid&roomId=${rm.id}`}
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setConfirmAction({
                                          type: 'delete_room',
                                          roomId: rm.id,
                                          roomLabel: `${b.code} R-${rm.roomNumber}`,
                                        })
                                      }
                                      className="px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold cursor-pointer"
                                    >
                                      {isBangla ? 'রুম মুছুন' : 'Delete'}
                                    </button>
                                  </div>
                                </div>

                                <div className="overflow-x-auto pb-1">
                                  <div className="min-w-[540px] rounded-xl border-2 border-[#0B4D2C]/70 bg-white/85 dark:bg-slate-950/70 p-3 space-y-2">
                                    {bigRows.map((rowSlots, rowIdx) => (
                                      <div
                                        key={rowIdx}
                                        className="grid grid-cols-[repeat(2,minmax(64px,1fr))_22px_repeat(2,minmax(64px,1fr))_22px_repeat(2,minmax(64px,1fr))] items-stretch gap-1.5"
                                      >
                                        {renderSlot(rowSlots[0])}
                                        {renderSlot(rowSlots[1])}
                                        <div className="flex items-center justify-center">
                                          <div className="w-px h-full border-l-2 border-dashed border-[#0B4D2C]/25" />
                                        </div>
                                        {renderSlot(rowSlots[2])}
                                        {renderSlot(rowSlots[3])}
                                        <div className="flex items-center justify-center">
                                          <div className="w-px h-full border-l-2 border-dashed border-[#0B4D2C]/25" />
                                        </div>
                                        {renderSlot(rowSlots[4])}
                                        {renderSlot(rowSlots[5])}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Dynamic Classroom & Batch Seat Grid (<=30 -> 2|Aisle|2, >30 -> 2|Aisle|4|Aisle|2) */}
            {renderClassroomGridSection()}

            {/* Compact Group Bento Boxes ("সিট বরাদ্দ") + Recent History */}
            {(() => {
              const cycleLabel = data?.activeCycleLabel || '39-41';
              const rollSet = new Set<string>(['39', '40', '41']);
              for (const st of students) {
                if (st.rollBatch) rollSet.add(String(st.rollBatch));
              }
              const rollCards = Array.from(rollSet)
                .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
                .map((r) => ({ key: `ROLL_${r}`, title: `SBMC ${r}` }));
              const tradeCards = [
                { key: 'CREATIVE_A', title: `Creative A (${cycleLabel})` },
                { key: 'CREATIVE_B', title: `Creative B (${cycleLabel})` },
                { key: 'BUSINESS', title: `Business (${cycleLabel})` },
              ];
              const groupBoxes = [
                ...rollCards,
                ...tradeCards,
                ...(unassignedStudents.length > 0
                  ? [{ key: 'UNASSIGNED', title: isBangla ? 'সিটবিহীন / উঠানো হয়েছে' : 'Unassigned / Vacated' }]
                  : []),
              ];

              const getGroupStudents = (groupKey: string) => {
                if (groupKey === 'UNASSIGNED') return unassignedStudents;
                return students.filter((st: any) => matchesStudentGroup(st, groupKey));
              };

              const allAssignedOverall = students.length > 0 && unassignedStudents.length === 0;
              const activeGroupList = selectedGroupCard ? getGroupStudents(selectedGroupCard.key) : [];
              const qGroup = groupRollSearch.trim().toLowerCase();
              const activeGroupFiltered = qGroup
                ? activeGroupList.filter(
                    (st: any) =>
                      String(st.studentIdNumber || '').toLowerCase().includes(qGroup) ||
                      String(st.user?.fullName || '').toLowerCase().includes(qGroup)
                  )
                : activeGroupList;

              const assignedInActiveGroup = activeGroupFiltered.filter((st: any) => Boolean(st.seatId));
              const unassignedInActiveGroup = activeGroupFiltered.filter((st: any) => !st.seatId);

              const rollProgressSummary = rollCards.map((c) => {
                const list = getGroupStudents(c.key);
                const assignedCount = list.filter((st: any) => Boolean(st.seatId)).length;
                return {
                  ...c,
                  total: list.length,
                  assigned: assignedCount,
                  missing: list.length - assignedCount,
                };
              });
              const coveredBatches = rollProgressSummary.filter((b) => b.assigned > 0);
              const pendingBatches = rollProgressSummary.filter((b) => b.missing > 0);

              return (
                <div className="glass-3d-bento rounded-[26px] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-base font-black text-slate-900 dark:text-white">
                        {selectedGroupCard ? selectedGroupCard.title : isBangla ? 'সিট বরাদ্দ' : 'Seat Allocations'}
                      </h2>
                      {students.length > 0 && (
                        <span
                          className={`px-3 py-0.5 rounded-full text-xs font-bold border ${
                            allAssignedOverall
                              ? 'bg-emerald-50 border-emerald-200 text-[#0B4D2C]'
                              : 'bg-amber-50 border-amber-200 text-amber-900'
                          }`}
                        >
                          {allAssignedOverall
                            ? isBangla ? 'সবাইকে সিট দেওয়া হয়েছে' : 'All Assigned'
                            : isBangla
                            ? `সিট দেওয়া হয়নি: ${d(unassignedStudents.length)} জন`
                            : `Unassigned: ${unassignedStudents.length}`}
                        </span>
                      )}
                    </div>

                    {selectedGroupCard && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={groupRollSearch}
                          onChange={(e) => setGroupRollSearch(e.target.value)}
                          placeholder={isBangla ? 'রোল বা নাম খুঁজুন...' : 'Search roll or name...'}
                          className="w-44 px-3 py-1.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 text-xs outline-none focus:border-[#0B4D2C]"
                        />
                        <div className="inline-flex rounded-xl bg-emerald-50 p-0.5 border border-emerald-200 text-[11px] font-bold">
                          <button
                            type="button"
                            onClick={() => setGroupViewMode('grid')}
                            className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                              groupViewMode === 'grid'
                                ? 'bg-[#0B4D2C] text-white'
                                : 'text-[#0B4D2C]'
                            }`}
                          >
                            {isBangla ? 'সিট অবস্থান ও বাকি' : 'Status View'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setGroupViewMode('table')}
                            className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                              groupViewMode === 'table'
                                ? 'bg-[#0B4D2C] text-white'
                                : 'text-[#0B4D2C]'
                            }`}
                          >
                            {isBangla ? 'তালিকা' : 'List'}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedGroupCard(null);
                            setGroupRollSearch('');
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-emerald-200 text-[#0B4D2C] dark:text-emerald-300 text-xs font-bold cursor-pointer hover:bg-emerald-50"
                        >
                          {isBangla ? '← সব বক্সে ফিরে যান' : '← Back to Boxes'}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Quick Batch Coverage Strip (Only shown in Bento Overview) */}
                  {!selectedGroupCard && students.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] bg-white/70 dark:bg-slate-900/50 border border-emerald-100 rounded-2xl px-3.5 py-2.5">
                      <span className="font-bold text-[#0B4D2C]">
                        {isBangla ? 'সিট দেওয়া হয়েছে:' : 'Covered:'}
                      </span>
                      {coveredBatches.length === 0 ? (
                        <span className="text-slate-500 font-semibold">
                          {isBangla ? 'এখনো কোনো ব্যাচে রুম-সিট বরাদ্দ হয়নি' : 'None yet'}
                        </span>
                      ) : (
                        coveredBatches.map((b) => (
                          <span
                            key={b.key}
                            className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B4D2C] font-bold"
                          >
                            {b.title} ({d(b.assigned)}/{d(b.total)})
                          </span>
                        ))
                      )}
                      <span className="text-slate-300">|</span>
                      <span className="font-bold text-amber-800">
                        {isBangla ? 'বাকি ব্যাচ:' : 'Pending:'}
                      </span>
                      {pendingBatches.length === 0 ? (
                        <span className="text-[#0B4D2C] font-bold">{isBangla ? 'সব সম্পন্ন' : 'All Done'}</span>
                      ) : (
                        pendingBatches.map((b) => (
                          <span
                            key={b.key}
                            className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-bold"
                          >
                            {b.title} ({d(b.missing)} {isBangla ? 'বাকি' : 'left'})
                          </span>
                        ))
                      )}
                    </div>
                  )}

                  {!selectedGroupCard ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {groupBoxes.map((box) => {
                        const list = getGroupStudents(box.key);
                        const assignedInBox = list.filter((st: any) => Boolean(st.seatId)).length;
                        const missingInBox = list.length - assignedInBox;
                        const isUnassignedBox = box.key === 'UNASSIGNED';
                        const isDone = !isUnassignedBox && list.length > 0 && missingInBox === 0;
                        const isZeroAssigned = !isUnassignedBox && assignedInBox === 0 && list.length > 0;

                        return (
                          <button
                            key={box.key}
                            type="button"
                            onClick={() => {
                              setSelectedGroupCard(box);
                              setGroupRollSearch('');
                            }}
                            className={`text-left p-4 rounded-2xl border transition cursor-pointer flex flex-col justify-between space-y-2 hover:-translate-y-0.5 shadow-xs ${
                              isUnassignedBox
                                ? 'bg-amber-50/70 border-amber-300 hover:border-amber-500'
                                : 'glass-emerald-card-subtle border-emerald-200/80 hover:border-[#0B4D2C]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 w-full">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  isUnassignedBox || isZeroAssigned
                                    ? 'bg-amber-100 border-amber-300 text-amber-900'
                                    : isDone
                                    ? 'bg-[#E8F8F0] border-emerald-200 text-[#047857]'
                                    : 'bg-sky-50 border-sky-200 text-sky-800'
                                }`}
                              >
                                {isUnassignedBox || isZeroAssigned
                                  ? isBangla ? 'সিট দেওয়া হয়নি' : 'Not Assigned'
                                  : isDone
                                  ? isBangla ? 'সবাইকে সিট দেওয়া হয়েছে' : 'All Assigned'
                                  : isBangla ? `সিট বাকি: ${d(missingInBox)} জন` : `${missingInBox} left`}
                              </span>
                              <span className="text-[11px] font-extrabold font-numeric text-slate-700 dark:text-slate-200">
                                {isUnassignedBox
                                  ? `${d(list.length)} জন`
                                  : `${d(assignedInBox)} / ${d(list.length)}`}
                              </span>
                            </div>

                            <div className="text-sm font-black text-slate-900 dark:text-white">
                              {box.title}
                            </div>

                            <div className="text-[11px] font-bold text-[#0B4D2C] dark:text-emerald-300">
                              {isBangla ? 'অবস্থান ও তালিকা দেখুন →' : 'View details →'}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : activeGroupFiltered.length === 0 ? (
                    <div className="p-8 rounded-2xl glass-emerald-card-subtle text-center text-xs text-slate-500">
                      {isBangla ? 'এই অনুসন্ধানে কোনো শিক্ষার্থী পাওয়া যায়নি।' : 'No matching students found.'}
                    </div>
                  ) : groupViewMode === 'grid' ? (
                    <div className="space-y-4">
                      {/* 1. ONLY Truly Assigned Students Shown with Their Real Hostel Seat */}
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-xs font-extrabold text-[#0B4D2C]">
                            {isBangla
                              ? `যাদের রুম ও সিট বরাদ্দ হয়েছে (${d(assignedInActiveGroup.length)} জন)`
                              : `Assigned Seats (${assignedInActiveGroup.length})`}
                          </h3>
                          {selectedGroupCard.key !== 'UNASSIGNED' && unassignedInActiveGroup.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setRoomBatchFilter(selectedGroupCard.key);
                                setRoomCap(
                                  String(Math.min(48, Math.max(6, Math.ceil(unassignedInActiveGroup.length / 6) * 6)))
                                );
                                setShowRoomModal(true);
                              }}
                              className="px-3 py-1 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white text-[11px] font-bold cursor-pointer shadow-xs"
                            >
                              {isBangla
                                ? `+ ${selectedGroupCard.title}-এর বাকি ${d(unassignedInActiveGroup.length)} জনকে রুমে বসান`
                                : `+ Assign ${unassignedInActiveGroup.length} to Room`}
                            </button>
                          )}
                        </div>

                        {assignedInActiveGroup.length === 0 ? (
                          <div className="p-4 rounded-xl border border-dashed border-amber-300 bg-amber-50/50 text-xs text-amber-900 font-semibold">
                            {isBangla
                              ? 'এই গ্রুপের কোনো শিক্ষার্থীকে এখনো আবাসিক রুম ও সিট দেওয়া হয়নি। কোনো সিটে তাদের নাম নেই।'
                              : 'No students in this group have been assigned a residential room seat yet.'}
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                            {assignedInActiveGroup.map((st: any) => (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => setRollDetailStudent(st)}
                                className="p-2.5 rounded-xl border-2 border-[#0B4D2C] bg-emerald-50/75 text-left hover:ring-2 hover:ring-[#0B4D2C]/40 transition cursor-pointer"
                              >
                                <div className="text-[10px] font-bold text-[#0B4D2C] truncate">
                                  {st.seatLabel}
                                </div>
                                <div className="font-mono font-black text-sm text-slate-900 mt-0.5">
                                  {st.studentIdNumber}
                                </div>
                                <div className="text-[10.5px] font-semibold text-slate-600 truncate">
                                  {st.user?.fullName}
                                </div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* 2. Unassigned Students Clearly Separated (NO Fake Seat Labels) */}
                      {unassignedInActiveGroup.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-emerald-100">
                          <h3 className="text-xs font-extrabold text-amber-800">
                            {isBangla
                              ? `যাদের এখনো কোনো সিট দেওয়া হয়নি (${d(unassignedInActiveGroup.length)} জন)`
                              : `Unassigned Students (${unassignedInActiveGroup.length})`}
                          </h3>
                          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                            {unassignedInActiveGroup.map((st: any) => (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => setRollDetailStudent(st)}
                                className="p-2.5 rounded-xl border border-amber-300 bg-amber-50/60 text-left hover:border-amber-500 transition cursor-pointer"
                              >
                                <div className="text-[9.5px] font-bold text-amber-800">
                                  {isBangla ? 'সিট নেই' : 'No Seat'}
                                </div>
                                <div className="font-mono font-black text-sm text-slate-900 mt-0.5">
                                  {st.studentIdNumber}
                                </div>
                                <div className="text-[10.5px] font-semibold text-slate-600 truncate">
                                  {st.user?.fullName}
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-2xl border border-emerald-100 dark:border-slate-700">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-emerald-50/70 dark:bg-emerald-950/50 text-[#0B4D2C] dark:text-emerald-200 font-extrabold">
                          <tr>
                            <th className="p-3">{isBangla ? 'রোল' : 'Roll'}</th>
                            <th className="p-3">{isBangla ? 'নাম' : 'Name'}</th>
                            <th className="p-3">{isBangla ? 'ব্যাচ ও গ্রুপ' : 'Batch & Group'}</th>
                            <th className="p-3">{isBangla ? 'বর্তমান সিট' : 'Seat'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-emerald-100/70 dark:divide-slate-800">
                          {activeGroupFiltered.map((st: any) => (
                            <tr
                              key={st.id}
                              onClick={() => setRollDetailStudent(st)}
                              className="hover:bg-emerald-50/40 cursor-pointer transition"
                            >
                              <td className="p-3 font-mono font-bold text-[#0B4D2C] underline decoration-emerald-200">
                                {st.studentIdNumber}
                              </td>
                              <td className="p-3 font-bold text-slate-900 dark:text-white">{st.user?.fullName}</td>
                              <td className="p-3 text-slate-600 font-semibold">
                                {st.rollBatch ? `SBMC ${st.rollBatch}` : st.batchName || '—'}
                                {buildTrackDisplay(st.trackGroup) ? ` · ${buildTrackDisplay(st.trackGroup)}` : ''}
                              </td>
                              <td className="p-3 font-bold">
                                {st.seatLabel ? (
                                  <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[#0B4D2C]">
                                    {st.seatLabel}
                                  </span>
                                ) : (
                                  <span className="px-2.5 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">
                                    {isBangla ? 'সিট দেওয়া হয়নি' : 'Unassigned'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })()}
          </>
        )}
      </div>

      {/* Modal: Roll Student Detail Pop-Up (clicking any roll in visual seat grid) */}
      <AppModal
        open={Boolean(rollDetailStudent)}
        onClose={() => setRollDetailStudent(null)}
        title={
          rollDetailStudent
            ? `${isBangla ? 'শিক্ষার্থীর তথ্য — রোল' : 'Student Info — Roll'} ${rollDetailStudent.studentIdNumber}`
            : ''
        }
        maxWidthClass="max-w-md"
      >
        {rollDetailStudent && (
          <div className="space-y-3 text-xs">
            <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#0B4D2C] text-white font-mono font-black text-xs">
                  {rollDetailStudent.studentIdNumber}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white border border-emerald-200 text-[#0B4D2C] font-bold">
                  {rollDetailStudent.rollBatch
                    ? `SBMC ${rollDetailStudent.rollBatch}`
                    : rollDetailStudent.batchName || '—'}
                  {buildTrackDisplay(rollDetailStudent.trackGroup)
                    ? ` · ${buildTrackDisplay(rollDetailStudent.trackGroup)}`
                    : ''}
                </span>
              </div>
              <div className="text-base font-black text-slate-900 pt-1">
                {rollDetailStudent.user?.fullName || '—'}
              </div>
              {rollDetailStudent.user?.phone && (
                <div className="text-slate-600 font-semibold font-numeric">
                  {isBangla ? 'মোবাইল: ' : 'Phone: '}
                  {rollDetailStudent.user.phone}
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
              <span className="font-bold text-slate-600">
                {isBangla ? 'আবাসিক সিট অবস্থান:' : 'Residential Seat:'}
              </span>
              {rollDetailStudent.seatLabel ? (
                <span className="px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 font-bold text-[#0B4D2C]">
                  {rollDetailStudent.seatLabel}
                </span>
              ) : (
                <span className="px-3 py-1 rounded-lg bg-amber-50 border border-amber-200 font-bold text-amber-800">
                  {isBangla ? 'সিট দেওয়া হয়নি' : 'Unassigned'}
                </span>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRollDetailStudent(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
              >
                {isBangla ? 'বন্ধ করুন' : 'Close'}
              </button>
            </div>
          </div>
        )}
      </AppModal>

      {/* Modal: Mobile Transfer History */}
      <AppModal
        open={Boolean(selectedTransfer)}
        onClose={() => setSelectedTransfer(null)}
        title={isBangla ? 'সিট পরিবর্তন বিবরণ' : 'Seat Change Details'}
        maxWidthClass="max-w-md"
      >
        {selectedTransfer && (
          <div className="space-y-2.5 text-xs">
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
              <div className="font-mono font-black text-[#0B4D2C] text-sm">{selectedTransfer.studentRoll}</div>
              <div className="font-bold text-slate-900 text-sm">{selectedTransfer.studentName}</div>
            </div>
            <div className="grid grid-cols-1 gap-2 p-3 rounded-xl border border-slate-200">
              <div><strong>{isBangla ? 'পূর্বের সিট: ' : 'Previous: '}</strong>{selectedTransfer.fromSeatLabel}</div>
              <div><strong>{isBangla ? 'নতুন অবস্থা: ' : 'New: '}</strong>{selectedTransfer.toSeatLabel}</div>
              <div><strong>{isBangla ? 'কারণ: ' : 'Reason: '}</strong>{selectedTransfer.reason}</div>
            </div>
          </div>
        )}
      </AppModal>

      {/* Modal: Click Any Seat for Instant Action */}
      <AppModal
        open={Boolean(activeSeatModal)}
        onClose={() => setActiveSeatModal(null)}
        title={
          activeSeatModal
            ? `${activeSeatModal.building.code} • রুম ${activeSeatModal.room.roomNumber} • সিট ${activeSeatModal.seat.seatNumber}`
            : ''
        }
        maxWidthClass="max-w-md"
      >
        {activeSeatModal && (() => {
          const { seat, room, building } = activeSeatModal;
          const occupant = seat.assignments?.[0]?.student;
          const seatLabel = `${building.code} R-${room.roomNumber}/${seat.seatNumber}`;
          const rowMatch = seat.seatNumber.match(/^([A-Z])(\d+)$/);
          const rowSlotOptions = rowMatch
            ? Array.from({ length: 6 }, (_, idx) => `${rowMatch[1]}${idx + 1}`)
                .filter((code) => code !== seat.seatNumber)
                .map((code) => ({ value: code, label: code }))
            : [];

          return (
            <div className="space-y-4 text-xs">
              {occupant ? (
                <>
                  <div className="p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200 space-y-1">
                    <div className="font-mono font-black text-base text-[#0B4D2C]">
                      {isBangla ? `রোল: ${occupant.studentIdNumber}` : `Roll: ${occupant.studentIdNumber}`}
                    </div>
                    <div className="font-bold text-slate-900 text-sm">{occupant.user?.fullName}</div>
                    <div className="text-slate-600">
                      {occupant.batch?.name || ''} • {occupant.user?.phone || ''}
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    <label className="block font-bold text-slate-700">
                      {isBangla ? 'অন্য খালি সিটে ট্রান্সফার করুন' : 'Transfer to another seat'}
                    </label>
                    <BrandedSelect
                      ariaLabel="Target seat"
                      placeholder={isBangla ? 'নতুন খালি সিট বেছে নিন' : 'Choose empty seat'}
                      value={modalTargetSeatId}
                      onChange={setModalTargetSeatId}
                      options={availableSeats}
                    />
                    <input
                      type="text"
                      value={modalReason}
                      onChange={(e) => setModalReason(e.target.value)}
                      placeholder={isBangla ? 'ট্রান্সফারের কারণ (ঐচ্ছিক)' : 'Transfer reason'}
                      className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white font-semibold"
                    />
                    <div className="flex flex-wrap justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmAction({
                            type: 'vacate_seat',
                            seatId: seat.id,
                            seatLabel: `${seatLabel} (${occupant.studentIdNumber})`,
                          })
                        }
                        className="px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold cursor-pointer"
                      >
                        {isBangla ? 'সিট খালি করুন' : 'Vacate Seat'}
                      </button>
                      <button
                        type="button"
                        disabled={!modalTargetSeatId}
                        onClick={() =>
                          setConfirmAction({
                            type: 'assign_seat',
                            studentId: occupant.id,
                            seatId: modalTargetSeatId,
                            reason: modalReason.trim(),
                          })
                        }
                        className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer disabled:opacity-45"
                      >
                        {isBangla ? 'ট্রান্সফার নিশ্চিত করুন' : 'Transfer Now'}
                      </button>
                    </div>
                  </div>
                </>
              ) : seat.status === 'AVAILABLE' ? (
                <div className="space-y-3">
                  <label className="block font-bold text-slate-700">
                    {isBangla ? 'এই সিটে শিক্ষার্থী বরাদ্দ করুন' : 'Assign student to this seat'}
                  </label>
                  <BrandedSelect
                    ariaLabel="Select student"
                    placeholder={isBangla ? 'রোল ও নাম নির্বাচন করুন' : 'Choose student'}
                    value={modalStudentId}
                    onChange={setModalStudentId}
                    options={students.map((st: any) => ({
                      value: st.id,
                      label: `${st.studentIdNumber} — ${st.user?.fullName}${st.seatLabel ? ` (${st.seatLabel})` : ''}`,
                    }))}
                  />
                  <input
                    type="text"
                    value={modalReason}
                    onChange={(e) => setModalReason(e.target.value)}
                    placeholder={isBangla ? 'মন্তব্য / কারণ (ঐচ্ছিক)' : 'Reason (optional)'}
                    className="w-full px-3.5 py-2 rounded-xl border border-emerald-200 bg-white font-semibold"
                  />
                  <div className="flex flex-wrap justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmAction({
                          type: 'toggle_seat_status',
                          seatId: seat.id,
                          nextStatus: 'MAINTENANCE',
                          seatLabel,
                        })
                      }
                      className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 font-bold cursor-pointer"
                    >
                      {isBangla ? 'মেরামতে রাখুন' : 'Mark Maintenance'}
                    </button>
                    <button
                      type="button"
                      disabled={!modalStudentId}
                      onClick={() =>
                        setConfirmAction({
                          type: 'assign_seat',
                          studentId: modalStudentId,
                          seatId: seat.id,
                          reason: modalReason.trim(),
                        })
                      }
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer disabled:opacity-45"
                    >
                      {isBangla ? 'সিট বরাদ্দ করুন' : 'Assign Seat'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-slate-600">
                    {isBangla
                      ? 'এই সিটটি বর্তমানে মেরামত / বন্ধ অবস্থায় রয়েছে।'
                      : 'This seat is currently under maintenance.'}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        type: 'toggle_seat_status',
                        seatId: seat.id,
                        nextStatus: 'AVAILABLE',
                        seatLabel,
                      })
                    }
                    className="w-full py-2.5 rounded-xl bg-[#0B4D2C] text-white font-bold cursor-pointer"
                  >
                    {isBangla ? 'পুনরায় ব্যবহারের জন্য চালু করুন' : 'Enable Seat'}
                  </button>
                </div>
              )}

                <div className="border-t border-slate-100 pt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700">
                      {isBangla ? 'সিটের সমস্যা / মেরামত রিপোর্ট করুন' : 'Report Seat / Table Issue'}
                    </span>
                    <select
                      aria-label="Seat issue priority"
                      value={seatIssuePriority}
                      onChange={(e) => setSeatIssuePriority(e.target.value)}
                      className="px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50/70 text-[11px] font-bold text-amber-900"
                    >
                      <option value="NORMAL">{isBangla ? 'সাধারণ' : 'Normal'}</option>
                      <option value="URGENT">{isBangla ? 'জরুরি' : 'Urgent'}</option>
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={seatIssueTitle}
                      onChange={(e) => setSeatIssueTitle(e.target.value)}
                      placeholder={isBangla ? 'যেমন: চেয়ারের হ্যান্ডেল বা টেবিল লুজ' : 'e.g. Loose chair or desk lock'}
                      className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold"
                    />
                    <button
                      type="button"
                      disabled={!seatIssueTitle.trim() || reportingSeatIssue}
                      onClick={async () => {
                        setReportingSeatIssue(true);
                        try {
                          const res = await fetch('/api/v1/residential', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              action: 'create_maintenance',
                              buildingId: building.id,
                              roomId: room.id,
                              title: `[সিট ${seat.seatNumber}] ${seatIssueTitle.trim()}`,
                              description:
                                seatIssueDesc.trim() ||
                                `${building.code} রুম ${room.roomNumber} সিট ${seat.seatNumber} এর সমস্যা`,
                              priority: seatIssuePriority,
                            }),
                          });
                          const json = await res.json();
                          if (!res.ok) {
                            toast.error(json.error || (isBangla ? 'রিপোর্ট পাঠানো যায়নি।' : 'Failed to submit report.'));
                            return;
                          }
                          toast.success(
                            isBangla
                              ? `সিট ${seat.seatNumber}-এর মেরামত টিকেট তৈরি হয়েছে!`
                              : `Maintenance ticket logged for seat ${seat.seatNumber}!`
                          );
                          setSeatIssueTitle('');
                          setSeatIssueDesc('');
                          await loadData();
                        } finally {
                          setReportingSeatIssue(false);
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 font-bold cursor-pointer disabled:opacity-45"
                    >
                      {reportingSeatIssue ? '...' : isBangla ? 'রিপোর্ট' : 'Report'}
                    </button>
                  </div>
                </div>

              {rowSlotOptions.length > 0 && (
                <div className="border-t border-slate-100 pt-3 space-y-2">
                  <label className="block font-bold text-slate-700">
                    {isBangla ? 'সিটের অবস্থান ডানে/বামে সরান ও নাম বদলান' : 'Move seat left/right in row'}
                  </label>
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <BrandedSelect
                        ariaLabel="Move to slot"
                        placeholder={isBangla ? 'নতুন অবস্থান (যেমন F6)' : 'Target slot'}
                        value={modalMoveSlotCode}
                        onChange={setModalMoveSlotCode}
                        options={rowSlotOptions}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={!modalMoveSlotCode}
                      onClick={() =>
                        setConfirmAction({
                          type: 'move_seat_slot',
                          roomId: room.id,
                          sourceSeatId: seat.id,
                          oldCode: seat.seatNumber,
                          targetSlotCode: modalMoveSlotCode,
                        })
                      }
                      className="px-3.5 py-2 rounded-xl bg-amber-600 text-white font-bold cursor-pointer disabled:opacity-45"
                    >
                      {isBangla ? 'সরান' : 'Move'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </AppModal>

      {/* Modal: Create Building & Floors */}
      <AppModal
        open={showBuildingModal}
        onClose={() => setShowBuildingModal(false)}
        title={isBangla ? 'নতুন আবাসিক ভবন ও ফ্লোর তৈরি' : 'Add Residential Building'}
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setConfirmAction({ type: 'create_building' });
          }}
          className="space-y-3 text-xs"
        >
          <input
            type="text"
            value={bldName}
            onChange={(e) => setBldName(e.target.value)}
            required
            placeholder={isBangla ? 'ভবনের নাম (যেমন: আস-সুন্নাহ ছাত্রাবাস - ১)' : 'Building Name'}
            className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              value={bldCode}
              onChange={(e) => setBldCode(e.target.value)}
              required
              placeholder={isBangla ? 'কোড (যেমন: BLD-1)' : 'Code (e.g. BLD-1)'}
              className="px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold"
            />
            <input
              type="number"
              min={1}
              max={20}
              value={bldFloors}
              onChange={(e) => setBldFloors(e.target.value)}
              required
              placeholder={isBangla ? 'মোট তলা' : 'Total Floors'}
              className="px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold"
            />
          </div>
          <input
            type="text"
            value={bldWarden}
            onChange={(e) => setBldWarden(e.target.value)}
            placeholder={isBangla ? 'ওয়ার্ডেন / সুপারের নাম (ঐচ্ছিক)' : 'Warden Name (optional)'}
            className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowBuildingModal(false)}
              className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
            >
              {isBangla ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer"
            >
              {isBangla ? 'ভবন তৈরি করুন' : 'Create Building'}
            </button>
          </div>
        </form>
      </AppModal>

      {/* Modal: Quick Single-Step Room & Batch Creation + Auto Assignment */}
      <AppModal
        open={showRoomModal}
        onClose={() => setShowRoomModal(false)}
        title={isBangla ? 'নতুন রুম ও ব্যাচ যুক্ত করুন (এক ধাপে সিট বরাদ্দ)' : 'Add Room & Assign Batch'}
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setConfirmAction({ type: 'create_room' });
          }}
          className="space-y-3 text-xs"
        >
          {floorOptions.length > 0 ? (
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'ভবন ও ফ্লোর' : 'Building & Floor'}
              </label>
              <BrandedSelect
                ariaLabel={isBangla ? 'ফ্লোর নির্বাচন' : 'Select Floor'}
                value={roomFloorId}
                onChange={setRoomFloorId}
                options={floorOptions}
              />
            </div>
          ) : (
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'ফ্লোর নির্বাচন করুন (অটো মূল ভবন তৈরি হবে)' : 'Select Floor (auto-creates Main Building)'}
              </label>
              <BrandedSelect
                ariaLabel={isBangla ? 'ফ্লোর নম্বর' : 'Floor Number'}
                value={roomFloorNum}
                onChange={setRoomFloorNum}
                options={[
                  { value: '1', label: isBangla ? '১ম তলা (মূল ভবন)' : '1st Floor' },
                  { value: '2', label: isBangla ? '২য় তলা (মূল ভবন)' : '2nd Floor' },
                  { value: '3', label: isBangla ? '৩য় তলা (মূল ভবন)' : '3rd Floor' },
                  { value: '4', label: isBangla ? '৪র্থ তলা (মূল ভবন)' : '4th Floor' },
                ]}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'রুম নম্বর' : 'Room No'}
              </label>
              <input
                type="text"
                value={roomNum}
                onChange={(e) => setRoomNum(e.target.value)}
                required
                placeholder={isBangla ? 'যেমন: 101' : 'e.g. 101'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {isBangla ? 'সিট সংখ্যা (১-৪৮)' : 'Seats (1-48)'}
              </label>
              <input
                type="number"
                min={1}
                max={48}
                value={roomCap}
                onChange={(e) => setRoomCap(e.target.value)}
                placeholder={isBangla ? 'অটো (২৪)' : 'Auto'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isBangla ? 'কোন ব্যাচ এই রুমে বসবে?' : 'Assign Batch to Room'}
            </label>
            <BrandedSelect
              ariaLabel={isBangla ? 'ব্যাচ নির্বাচন' : 'Select Batch'}
              value={roomBatchFilter}
              onChange={(val) => {
                setRoomBatchFilter(val);
                if (val !== 'NONE') {
                  const count = unassignedStudents.filter((st: any) =>
                    matchesStudentGroup(st, val)
                  ).length;
                  if (count > 0) {
                    setRoomCap(String(Math.min(48, Math.max(6, Math.ceil(count / 6) * 6))));
                  }
                }
              }}
              options={[
                ...batchGroupOptions.map((o) => {
                  const rem = unassignedStudents.filter((st: any) =>
                    matchesStudentGroup(st, o.value)
                  ).length;
                  return {
                    value: o.value,
                    label: `${o.label} (${isBangla ? `বাকি ${d(rem)} জন` : `${rem} unassigned`})`,
                  };
                }),
                {
                  value: 'NONE',
                  label: isBangla ? 'শুধু খালি রুম তৈরি (ব্যাচ ছাড়া)' : 'Empty Room Only',
                },
              ]}
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {isBangla ? 'অতিরিক্ত মন্তব্য / কাস্টম নোট (ঐচ্ছিক)' : 'Custom Note (optional)'}
            </label>
            <input
              type="text"
              value={roomBatchNote}
              onChange={(e) => setRoomBatchNote(e.target.value)}
              placeholder={isBangla ? 'যেমন: সকাল সেশন / বিশেষ ব্যাচ নোট' : 'Optional batch note'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white dark:bg-slate-900 font-semibold"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowRoomModal(false)}
              className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold cursor-pointer"
            >
              {isBangla ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer"
            >
              {isBangla ? 'রুম তৈরি ও সিট বরাদ্দ করুন' : 'Create Room & Assign'}
            </button>
          </div>
        </form>
      </AppModal>

      {/* Unified Confirmation Pop-Up */}
      <ConfirmActionModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeConfirmed}
        loading={submitting}
        tone={
          confirmAction?.type === 'delete_building' ||
          confirmAction?.type === 'delete_room' ||
          confirmAction?.type === 'vacate_seat' ||
          confirmAction?.type === 'clear_classroom_seats' ||
          confirmAction?.type === 'clear_all_hostel' ||
          confirmAction?.type === 'delete_saved_plan'
            ? 'danger'
            : 'emerald'
        }
        title={
          confirmAction?.type === 'save_classroom_seats'
            ? isBangla ? 'সিট বিন্যাস সংরক্ষণ ও হিস্ট্রি যুক্ত নিশ্চিতকরণ' : 'Confirm Save Seat Plan'
            : confirmAction?.type === 'clear_classroom_seats'
            ? isBangla ? 'সিট খালি করা নিশ্চিতকরণ' : 'Confirm Clear Seats'
            : confirmAction?.type === 'lottery_classroom' || confirmAction?.type === 'lottery_saved_plan'
            ? isBangla ? 'লটারি দিয়ে সিট বদল নিশ্চিতকরণ' : 'Confirm Lottery Rotation'
            : confirmAction?.type === 'delete_saved_plan'
            ? isBangla ? 'সংরক্ষিত সিট বিন্যাস মুছে ফেলা' : 'Delete Saved Seat Plan'
            : confirmAction?.type === 'create_building'
            ? isBangla ? 'নতুন ভবন তৈরি নিশ্চিতকরণ' : 'Confirm New Building'
            : confirmAction?.type === 'create_room'
            ? isBangla ? 'নতুন রুম ও সিট নিশ্চিতকরণ' : 'Confirm Room & Seats'
            : confirmAction?.type === 'clear_all_hostel'
            ? isBangla ? 'সব রুম ও সিট পরিষ্কার নিশ্চিতকরণ' : 'Confirm Clear All Rooms'
            : confirmAction?.type === 'assign_seat'
            ? isBangla ? 'সিট বরাদ্দ / ট্রান্সফার নিশ্চিতকরণ' : 'Confirm Seat Allocation'
            : confirmAction?.type === 'auto_assign'
            ? isBangla ? 'অটো সিট বণ্টন নিশ্চিতকরণ' : 'Confirm Auto Seat Distribution'
            : confirmAction?.type === 'move_seat_slot'
            ? isBangla ? 'সিটের অবস্থান পরিবর্তন নিশ্চিতকরণ' : 'Confirm Move Seat Position'
            : confirmAction?.type === 'vacate_seat'
            ? isBangla ? 'সিট খালি করা নিশ্চিতকরণ' : 'Confirm Vacate Seat'
            : confirmAction?.type === 'delete_room'
            ? isBangla ? 'রুম মুছে ফেলা নিশ্চিতকরণ' : 'Confirm Delete Room'
            : confirmAction?.type === 'delete_building'
            ? isBangla ? 'ভবন মুছে ফেলা নিশ্চিতকরণ' : 'Confirm Delete Building'
            : isBangla ? 'সিটের অবস্থা পরিবর্তন' : 'Confirm Seat Status Change'
        }
        message={
          confirmAction?.type === 'save_classroom_seats'
            ? isBangla
              ? 'এই ব্যাচের সিট বিন্যাস সংরক্ষণ করে সিট হিস্ট্রিতে যুক্ত করতে চান?'
              : 'Save this seat plan into Seat History?'
            : confirmAction?.type === 'clear_classroom_seats'
            ? isBangla
              ? 'আপনি কি নিশ্চিতভাবে সব ঘরের রোল নম্বর মুছে খালি করতে চান?'
              : 'Clear all roll numbers from grid?'
            : confirmAction?.type === 'lottery_classroom' || confirmAction?.type === 'lottery_saved_plan'
            ? isBangla
              ? 'লটারির মাধ্যমে সামনের কাতার পেছনে, পেছনের কাতার সামনে এবং দ্বিতীয় ও মাঝের কাতারগুলো এলোমেলো বদল করে সংরক্ষণ করতে চান?'
              : 'Rotate front/back and middle rows by lottery shuffle and save?'
            : confirmAction?.type === 'delete_saved_plan'
            ? isBangla
              ? `"${confirmAction.title}"-এর সংরক্ষিত সিট হিস্ট্রি মুছে ফেলতে চান?`
              : `Delete saved plan "${confirmAction.title}"?`
            : confirmAction?.type === 'create_building'
            ? isBangla
              ? `আপনি কি "${bldName.trim()}" (${bldCode.trim()}) ভবনটি ${bldFloors}টি ফ্লোরসহ তৈরি করতে চান?`
              : `Create building "${bldName.trim()}"?`
            : confirmAction?.type === 'create_room'
            ? isBangla
              ? `আপনি কি রুম "${roomNum.trim()}" (${roomCap}টি সিটসহ) তৈরি করতে চান?`
              : `Create room "${roomNum.trim()}" with ${roomCap} seats?`
            : confirmAction?.type === 'clear_all_hostel'
            ? isBangla
              ? 'আপনি কি সব ভবন, রুম ও ক্লাসরুম সিটের রেকর্ড পরিষ্কার করতে চান?'
              : 'Clear all buildings, rooms, and seats?'
            : confirmAction?.type === 'assign_seat'
            ? isBangla
              ? 'আপনি কি নির্বাচিত শিক্ষার্থীকে এই সিটে বরাদ্দ / ট্রান্সফার করতে চান?'
              : 'Assign or transfer the selected student?'
            : confirmAction?.type === 'auto_assign'
            ? isBangla
              ? `প্রথম কাতার থেকে ক্রমানুসারে সিটবিহীন ${d(filteredUnassignedForAuto.length)} জন শিক্ষার্থীকে খালি সিটে বসাতে চান?`
              : `Auto-assign ${filteredUnassignedForAuto.length} students row-by-row?`
            : confirmAction?.type === 'move_seat_slot'
            ? isBangla
              ? `আপনি কি সিট "${confirmAction.oldCode}" সরিয়ে "${confirmAction.targetSlotCode}" অবস্থানে নিয়ে যেতে চান?`
              : `Move seat "${confirmAction.oldCode}" to "${confirmAction.targetSlotCode}"?`
            : confirmAction?.type === 'vacate_seat'
            ? isBangla
              ? `আপনি কি নিশ্চিতভাবে "${confirmAction.seatLabel}" সিটটি খালি করতে চান?`
              : `Vacate seat "${confirmAction.seatLabel}"?`
            : confirmAction?.type === 'delete_room'
            ? isBangla
              ? `আপনি কি নিশ্চিতভাবে "${confirmAction.roomLabel}" রুমটি (ভেতরের বরাদ্দসহ খালি করে) মুছে ফেলতে চান?`
              : `Delete room "${confirmAction.roomLabel}"?`
            : confirmAction?.type === 'delete_building'
            ? isBangla
              ? `আপনি কি নিশ্চিতভাবে "${confirmAction.buildingName}" ভবনটি (ভেতরের সব রুম ও বরাদ্দ খালি করে) মুছে ফেলতে চান?`
              : `Delete building "${confirmAction.buildingName}"?`
            : confirmAction?.type === 'toggle_seat_status'
            ? isBangla
              ? `"${confirmAction.seatLabel}" সিটের অবস্থা পরিবর্তন করতে চান?`
              : `Change status of seat "${confirmAction.seatLabel}"?`
            : ''
        }
      />
    </DashboardShell>
  );
}
