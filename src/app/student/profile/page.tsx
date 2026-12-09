'use client';

import React, { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { AppModal } from '@/components/ui/AppModal';
import { formatTrackLabel, inferRollBatchNumber } from '@/lib/group-labels';
import { getDocTypeLabel, STUDENT_DOC_TYPES } from '@/lib/student-documents';
import { BrandedSelect } from '@/components/ui/BrandedSelect';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import toast from 'react-hot-toast';

export default function StudentProfilePage() {
  const { refreshUser, logout } = useAuth();
  const { isBangla, d } = useLanguage();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  const [fatherName, setFatherName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [nidNumber, setNidNumber] = useState('');
  const [birthCertNumber, setBirthCertNumber] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [address, setAddress] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [saving, setSaving] = useState(false);

  const [docType, setDocType] = useState('NID');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const [showQrModal, setShowQrModal] = useState(false);
  const [showPhotoViewModal, setShowPhotoViewModal] = useState(false);
  const qrWrapRef = useRef<HTMLDivElement>(null);

  // Facebook-style Photo Crop/Zoom/Position modal state
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [rawImageSrc, setRawImageSrc] = useState<string>('');
  const [zoom, setZoom] = useState(1.1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/dashboard', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setData(json);
        const st = json.student;
        if (st) {
          setFatherName(st.fatherName || '');
          setPhone(st.user?.phone || '');
          setEmail(st.user?.email || '');
          setNidNumber(st.nidNumber || '');
          setBirthCertNumber(st.birthCertNumber || '');
          setDateOfBirth(st.dateOfBirth ? new Date(st.dateOfBirth).toISOString().slice(0, 10) : '');
          setAddress(st.address || '');
          setBloodGroup(st.bloodGroup || '');
          setEmergencyContactName(st.emergencyContactName || '');
          setEmergencyContactPhone(st.emergencyContactPhone || '');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/v1/students', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_my_profile',
          fatherName,
          phone,
          email,
          nidNumber,
          birthCertNumber,
          dateOfBirth: dateOfBirth || null,
          address,
          bloodGroup,
          emergencyContactName,
          emergencyContactPhone,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'তথ্য আপডেট করা যায়নি।' : 'Failed to update profile.'));
        return;
      }
      toast.success(isBangla ? 'আপনার প্রোফাইল আপডেট হয়েছে!' : 'Profile updated!');
      setEditing(false);
      await loadProfile();
    } finally {
      setSaving(false);
    }
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!st?.id || !docFile) {
      toast.error(isBangla ? 'অনুগ্রহ করে একটি ফাইল বা ছবি নির্বাচন করুন।' : 'Please choose a file.');
      return;
    }
    setUploadingDoc(true);
    try {
      const fd = new FormData();
      fd.set('docType', docType);
      fd.set('file', docFile);
      const res = await fetch(`/api/v1/students/${st.id}/documents`, {
        method: 'POST',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || (isBangla ? 'আপলোড করা যায়নি।' : 'Upload failed.'));
        return;
      }
      toast.success(isBangla ? 'ডকুমেন্ট সফলভাবে আপলোড হয়েছে!' : 'Document uploaded!');
      setDocFile(null);
      await loadProfile();
    } finally {
      setUploadingDoc(false);
    }
  };

  const handlePickPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setRawImageSrc(String(reader.result || ''));
      setZoom(1.1);
      setOffsetX(0);
      setOffsetY(0);
      setCropModalOpen(true);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveCroppedPhoto = async () => {
    if (!rawImageSrc) return;
    setUploadingPhoto(true);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = rawImageSrc;
      });
      const size = 320;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      const minSide = Math.min(img.width, img.height);
      const scale = (size / minSide) * zoom;
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const dx = (size - drawW) / 2 + offsetX;
      const dy = (size - drawH) / 2 + offsetY;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, dx, dy, drawW, drawH);

      const croppedDataUrl = canvas.toDataURL('image/jpeg', 0.88);
      const res = await fetch('/api/v1/students', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update_my_profile', photoUrl: croppedDataUrl }),
      });
      if (!res.ok) {
        toast.error(isBangla ? 'ছবি সেভ করা যায়নি।' : 'Failed to save photo.');
        return;
      }
      toast.success(isBangla ? 'প্রোফাইল ছবি সেভ হয়েছে!' : 'Profile photo saved!');
      setCropModalOpen(false);
      await Promise.all([loadProfile(), refreshUser()]);
    } catch {
      toast.error(isBangla ? 'ছবি প্রসেস করা যায়নি।' : 'Could not process image.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleDownloadQr = () => {
    const svgEl = qrWrapRef.current?.querySelector('svg');
    if (!svgEl || !st) return;
    const svgData = new XMLSerializer().serializeToString(svgEl);
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const size = 400;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, 24, 24, size - 48, size - 48);
        const link = document.createElement('a');
        link.download = `SBMC-QR-${st.studentIdNumber}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const st = data?.student;
  const rollBatchNo = st ? inferRollBatchNumber(st.studentIdNumber) : null;
  const sbmcBatchLabel = rollBatchNo ? `SBMC ${rollBatchNo}` : st?.batch?.name || 'SBMC';

  return (
    <DashboardShell>
      {loading || !st ? (
        <div className="p-8 glass-3d-bento rounded-[26px] text-center text-xs text-slate-500">
          {isBangla ? 'প্রোফাইল লোড হচ্ছে...' : 'Loading profile...'}
        </div>
      ) : (
        <div className="space-y-4 max-w-3xl mx-auto">
          {/* Centered Circular Profile Header */}
          <div className="glass-3d-bento rounded-[26px] p-5 sm:p-6 flex flex-col items-center text-center space-y-3">
            <div>
              {st.photoUrl ? (
                <button
                  type="button"
                  onClick={() => setShowPhotoViewModal(true)}
                  className="rounded-full focus:outline-none cursor-pointer group"
                  title={isBangla ? 'ছবি বড় করে দেখুন' : 'View full photo'}
                >
                  <img
                    src={st.photoUrl}
                    alt={st.user?.fullName || 'Student'}
                    className="w-24 h-24 rounded-full object-cover border-2 border-emerald-300 bg-white shadow-md group-hover:scale-105 transition"
                  />
                </button>
              ) : (
                <div className="w-24 h-24 rounded-full bg-emerald-50 border-2 border-emerald-300 flex items-center justify-center text-[#0B4D2C] shadow-md">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-11 h-11" aria-hidden="true">
                    <circle cx="12" cy="8.5" r="4" />
                    <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
                  </svg>
                </div>
              )}
            </div>

            <div className="space-y-1">
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">{st.user?.fullName}</h1>
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
                <span className="px-2.5 py-0.5 rounded-full bg-[#E8F8F0] border border-emerald-200 text-[#0B4D2C] font-mono">
                  {isBangla ? 'রোল:' : 'Roll:'} {st.studentIdNumber}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/80 border border-emerald-200 text-slate-700">
                  {sbmcBatchLabel}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/80 border border-emerald-200 text-slate-700">
                  {formatTrackLabel(st.trackGroup, null, isBangla) || 'Common'}
                </span>
              </div>
              {st.residentialAssigns?.[0]?.seat && (
                <p className="text-[11px] text-slate-500 font-semibold">
                  Room {st.residentialAssigns[0].seat.room?.roomNumber || ''} ({st.residentialAssigns[0].seat.seatNumber || ''})
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="px-5 py-2 rounded-xl bg-[#0B4D2C] text-white text-xs font-bold hover:bg-[#13884D] cursor-pointer shadow-xs"
            >
              {editing ? (isBangla ? 'বাতিল করুন' : 'Cancel') : isBangla ? 'প্রোফাইল এডিট' : 'Profile Edit'}
            </button>
          </div>

          {editing ? (
            <form onSubmit={handleSave} className="glass-3d-bento rounded-[26px] p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-emerald-100">
                <h2 className="text-sm font-extrabold text-[#0B4D2C]">
                  {isBangla ? 'প্রোফাইল এডিট করুন' : 'Edit Profile Information'}
                </h2>
                <div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-300 text-[#0B4D2C] font-bold hover:bg-emerald-100 cursor-pointer"
                  >
                    {st.photoUrl
                      ? isBangla
                        ? 'ছবি পরিবর্তন করুন'
                        : 'Change Photo'
                      : isBangla
                      ? 'ছবি যোগ করুন'
                      : 'Add Photo'}
                  </button>
                  <input ref={fileInputRef} type="file" accept="image/*" onChange={handlePickPhoto} className="hidden" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'পিতার নাম' : "Father's Name"}</label>
                  <input type="text" value={fatherName} onChange={(e) => setFatherName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white font-semibold" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'মোবাইল নাম্বার' : 'Phone'}</label>
                  <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white font-semibold" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'জিমেইল / ইমেইল' : 'Gmail / Email'}</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="example@gmail.com" className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white font-semibold" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'এনআইডি নম্বর' : 'NID Number'}</label>
                  <input type="text" value={nidNumber} onChange={(e) => setNidNumber(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white font-semibold font-numeric" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'জন্মনিবন্ধন নম্বর' : 'Birth Certificate No'}</label>
                  <input type="text" value={birthCertNumber} onChange={(e) => setBirthCertNumber(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white font-semibold font-numeric" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'জন্মতারিখ' : 'Date of Birth'}</label>
                  <input type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white font-semibold" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'রক্তের গ্রুপ' : 'Blood Group'}</label>
                  <input type="text" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} placeholder="O+" className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white font-semibold" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'ঠিকানা' : 'Address'}</label>
                  <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white font-semibold" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'জরুরি যোগাযোগকারীর নাম' : 'Emergency Name'}</label>
                  <input type="text" value={emergencyContactName} onChange={(e) => setEmergencyContactName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white font-semibold" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'জরুরি মোবাইল' : 'Emergency Phone'}</label>
                  <input type="tel" value={emergencyContactPhone} onChange={(e) => setEmergencyContactPhone(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white font-semibold" />
                </div>
              </div>
              <div className="flex justify-end pt-1">
                <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white font-bold cursor-pointer">
                  {saving ? (isBangla ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : isBangla ? 'সংরক্ষণ করুন' : 'Save Changes'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="glass-3d-bento rounded-[26px] p-5 grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-slate-500 block">{isBangla ? 'রোল নম্বর' : 'Roll No'}</span>
                  <strong className="font-mono text-slate-900">{st.studentIdNumber}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{isBangla ? 'রেজিস্ট্রেশন নং' : 'Registration No'}</span>
                  <strong className="font-mono text-slate-900">{st.registrationNo}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{isBangla ? 'পিতার নাম' : "Father's Name"}</span>
                  <strong className="text-slate-900">{st.fatherName || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{isBangla ? 'এনআইডি নম্বর' : 'NID Number'}</span>
                  <strong className="font-mono text-slate-900">{st.nidNumber || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{isBangla ? 'জন্মনিবন্ধন নম্বর' : 'Birth Cert No'}</span>
                  <strong className="font-mono text-slate-900">{st.birthCertNumber || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{isBangla ? 'মোবাইল নাম্বার' : 'Phone'}</span>
                  <strong className="font-numeric text-slate-900">{st.user?.phone || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{isBangla ? 'জিমেইল / ইমেইল' : 'Gmail / Email'}</span>
                  <strong className="text-slate-900 break-all">{st.user?.email || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{isBangla ? 'রক্তের গ্রুপ' : 'Blood Group'}</span>
                  <strong className="text-slate-900">{st.bloodGroup || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{isBangla ? 'জন্মতারিখ' : 'Date of Birth'}</span>
                  <strong className="font-numeric text-slate-900">
                    {st.dateOfBirth ? d(new Date(st.dateOfBirth).toISOString().slice(0, 10)) : '—'}
                  </strong>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500 block">{isBangla ? 'ঠিকানা' : 'Address'}</span>
                  <strong className="text-slate-900">{st.address || '—'}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500 block">{isBangla ? 'জরুরি যোগাযোগ' : 'Emergency Contact'}</span>
                  <strong className="text-slate-900">
                    {st.emergencyContactName || '—'}{st.emergencyContactPhone ? ` (${st.emergencyContactPhone})` : ''}
                  </strong>
                </div>
              </div>

              {/* Self-Upload Required Documents Card */}
              <div className="glass-3d-bento rounded-[26px] p-5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 pb-2.5">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#0B4D2C]">
                      {isBangla ? 'প্রয়োজনীয় ডকুমেন্ট ও সনদ আপলোড' : 'Required Documents & Certificates'}
                    </h2>
                    <p className="text-[11px] text-slate-500 font-semibold">
                      {isBangla
                        ? 'যেসব তথ্য বা ডকুমেন্ট খালি আছে, এখান থেকে নিজে আপলোড করুন'
                        : 'Upload any missing documents directly from your profile'}
                    </p>
                  </div>
                  {(data?.missingDocs || []).length > 0 ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[10.5px]">
                      {isBangla ? 'ডকুমেন্ট জমা বাকি' : 'Docs Pending'}
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#0B4D2C] border border-emerald-200 font-bold text-[10.5px]">
                      {isBangla ? 'সব ডকুমেন্ট সম্পূর্ণ' : 'Docs Complete'}
                    </span>
                  )}
                </div>

                {st.id && (
                  <form onSubmit={handleUploadDoc} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-5">
                      <BrandedSelect
                        ariaLabel={isBangla ? 'ডকুমেন্টের ধরন' : 'Document Type'}
                        value={docType}
                        onChange={setDocType}
                        options={STUDENT_DOC_TYPES.map((dt) => ({
                          value: dt.key,
                          label: isBangla ? dt.bn : dt.en,
                        }))}
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <input
                        type="file"
                        accept="image/*,.pdf,.doc,.docx"
                        onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                        className="w-full text-[11px] file:mr-2 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:bg-emerald-50 file:text-[#0B4D2C] file:font-bold cursor-pointer"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        disabled={uploadingDoc || !docFile}
                        className="w-full px-3 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                      >
                        {uploadingDoc ? '...' : isBangla ? 'আপলোড' : 'Upload'}
                      </button>
                    </div>
                  </form>
                )}

                <div className="space-y-1.5">
                  {(data?.documents || []).map((doc: any) => (
                    <div
                      key={doc.id}
                      className="p-2.5 rounded-xl bg-emerald-50/50 border border-emerald-100 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-[#0B4D2C] block">
                          {getDocTypeLabel(doc.docType, isBangla)}
                        </span>
                        <span className="text-[10.5px] text-slate-500 truncate block">{doc.fileName}</span>
                      </div>
                      {st.id && (
                        <a
                          href={`/api/v1/students/${st.id}/documents?docId=${encodeURIComponent(doc.id)}`}
                          className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-[#0B4D2C] font-bold hover:bg-emerald-50 shrink-0"
                        >
                          {isBangla ? 'ডাউনলোড' : 'Download'}
                        </a>
                      )}
                    </div>
                  ))}
                  {(data?.documents || []).length === 0 && (
                    <p className="text-[11px] text-slate-400 text-center py-2">
                      {isBangla ? 'এখনো কোনো ডকুমেন্ট আপলোড করা হয়নি।' : 'No documents uploaded yet.'}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="w-full glass-3d-bento rounded-[22px] p-4 flex items-center justify-between gap-3 text-left hover:border-emerald-400 active:scale-[0.99] transition cursor-pointer"
              >
                <div>
                  <p className="text-sm font-extrabold text-[#0B4D2C]">
                    {isBangla ? 'কিউআর কোড' : 'QR Code'}
                  </p>
                  <p className="text-[11px] text-slate-500 font-semibold">
                    {isBangla ? 'কিউআর কোড দেখতে ও ডাউনলোড করতে ক্লিক করুন' : 'Click to view and download your QR code'}
                  </p>
                </div>
                <span className="px-3 py-1.5 rounded-xl bg-[#E8F8F0] border border-emerald-200 text-[#0B4D2C] text-xs font-bold shrink-0">
                  {isBangla ? 'দেখুন' : 'View'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => logout()}
                className="w-full py-3 rounded-2xl border border-rose-200 bg-rose-50/90 text-rose-700 text-xs font-extrabold hover:bg-rose-100 active:scale-[0.99] transition cursor-pointer"
              >
                {isBangla ? 'লগআউট করুন' : 'Sign Out'}
              </button>
            </div>
          )}

          {/* QR Code View & Download Modal */}
          <AppModal
            open={showQrModal}
            onClose={() => setShowQrModal(false)}
            title={isBangla ? 'কিউআর কোড' : 'QR Code'}
            subtitle={st.user?.fullName || ''}
            maxWidthClass="max-w-xs"
          >
            <div className="flex flex-col items-center text-center space-y-4 py-2">
              <div ref={qrWrapRef} className="p-4 rounded-2xl bg-white border border-emerald-200 shadow-xs">
                <QRCodeSVG value={`SBMC:ID:${st.studentIdNumber}`} size={180} />
              </div>
              <p className="text-xs font-mono font-bold text-[#0B4D2C]">{st.studentIdNumber}</p>
              <button
                type="button"
                onClick={handleDownloadQr}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#0B4D2C] to-[#13884D] text-white text-xs font-bold hover:opacity-95 cursor-pointer"
              >
                {isBangla ? 'কিউআর কোড ডাউনলোড করুন' : 'Download QR Code'}
              </button>
            </div>
          </AppModal>

          {/* Full Photo View Modal */}
          <AppModal
            open={showPhotoViewModal}
            onClose={() => setShowPhotoViewModal(false)}
            title={st.user?.fullName || (isBangla ? 'প্রোফাইল ছবি' : 'Profile Photo')}
            maxWidthClass="max-w-sm"
          >
            <div className="flex flex-col items-center justify-center py-2">
              {st.photoUrl && (
                <img
                  src={st.photoUrl}
                  alt={st.user?.fullName || 'Student'}
                  className="w-64 h-64 rounded-full object-cover border-2 border-emerald-300 shadow-lg"
                />
              )}
            </div>
          </AppModal>

          {/* Facebook-Style Photo Crop & Resize Modal */}
          <AppModal
            open={cropModalOpen}
            onClose={() => setCropModalOpen(false)}
            title={isBangla ? 'প্রোফাইল ছবি কাস্টমাইজ করুন' : 'Customize Profile Photo'}
            maxWidthClass="max-w-sm"
          >
            <div className="space-y-4 text-xs">
              <div className="flex justify-center">
                <div className="w-48 h-48 rounded-full overflow-hidden border-2 border-emerald-400 bg-slate-100 relative">
                  {rawImageSrc && (
                    <img
                      src={rawImageSrc}
                      alt="Preview"
                      style={{
                        transform: `translate(${offsetX}px, ${offsetY}px) scale(${zoom})`,
                        transformOrigin: 'center center',
                      }}
                      className="w-full h-full object-cover select-none pointer-events-none"
                    />
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'জুম (বড়/ছোট)' : 'Zoom'}</label>
                  <input type="range" min="1" max="3" step="0.05" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full accent-[#0B4D2C]" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'ডানে/বামে' : 'Horizontal'}</label>
                    <input type="range" min="-80" max="80" step="2" value={offsetX} onChange={(e) => setOffsetX(Number(e.target.value))} className="w-full accent-[#0B4D2C]" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'উপরে/নিচে' : 'Vertical'}</label>
                    <input type="range" min="-80" max="80" step="2" value={offsetY} onChange={(e) => setOffsetY(Number(e.target.value))} className="w-full accent-[#0B4D2C]" />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setCropModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-bold cursor-pointer">
                  {isBangla ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={handleSaveCroppedPhoto}
                  className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] disabled:opacity-50 cursor-pointer"
                >
                  {uploadingPhoto ? (isBangla ? 'সেভ হচ্ছে...' : 'Saving...') : isBangla ? 'ছবি সেভ করুন' : 'Save Photo'}
                </button>
              </div>
            </div>
          </AppModal>
        </div>
      )}
    </DashboardShell>
  );
}
