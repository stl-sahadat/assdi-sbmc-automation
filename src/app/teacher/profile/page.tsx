'use client';

import React, { useEffect, useState } from 'react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import toast from 'react-hot-toast';

export default function TeacherProfilePage() {
  const { isBangla } = useLanguage();
  const { logout } = useAuth();
  const [profileData, setProfileData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [editing, setEditing] = useState(false);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [bio, setBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const tRes = await fetch('/api/v1/teachers', { cache: 'no-store' });
      if (tRes.ok) {
        const tJson = await tRes.json();
        const me = tJson.teachers?.[0] || null;
        setProfileData(me);
        if (me) {
          setPhone(me.user?.phone || '');
          setEmail(me.user?.email || '');
          setAddress(me.address || '');
          setBio(me.bio || '');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch('/api/v1/teachers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_my_profile',
          phone,
          email,
          address,
          bio,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to update profile');
        return;
      }
      toast.success(isBangla ? 'প্রোফাইল তথ্য সংরক্ষিত হয়েছে!' : 'Profile updated!');
      setEditing(false);
      await loadProfile();
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error(isBangla ? 'ছবির সাইজ ২ মেগাবাইটের কম হতে হবে।' : 'Photo must be under 2MB.');
      return;
    }
    setUploadingPhoto(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image'));
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/v1/teachers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'upload_teacher_photo', photoUrl: dataUrl }),
      });
      if (!res.ok) {
        toast.error(isBangla ? 'ছবি আপলোড করা যায়নি।' : 'Failed to upload photo.');
        return;
      }
      toast.success(isBangla ? 'প্রোফাইল ছবি আপলোড হয়েছে!' : 'Profile photo updated!');
      await loadProfile();
    } finally {
      setUploadingPhoto(false);
    }
  };

  const assignments = profileData?.user?.teacherAssignments || [];
  const uniqueSubjects = Array.from(
    new Map(assignments.map((a: any) => [a.subjectId, a.subject])).values()
  ) as any[];

  return (
    <DashboardShell>
      <div className="space-y-5 max-w-4xl mx-auto">
        <div className="glass-3d-bento rounded-[26px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              {profileData?.photoUrl ? (
                <img
                  src={profileData.photoUrl}
                  alt={profileData.user?.fullName || 'Teacher'}
                  className="w-18 h-18 rounded-2xl object-cover border-2 border-emerald-200"
                />
              ) : (
                <div className="w-18 h-18 rounded-2xl bg-emerald-100 text-[#0B4D2C] font-black text-2xl flex items-center justify-center">
                  {String(profileData?.user?.fullName || 'T').slice(0, 1)}
                </div>
              )}
              <label className="mt-1.5 block text-center px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[#0B4D2C] text-[10px] font-bold cursor-pointer hover:bg-emerald-100">
                {uploadingPhoto ? '...' : isBangla ? 'ছবি পরিবর্তন' : 'Photo'}
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#E8F8F0] border border-emerald-200 text-[#0B4D2C] font-mono text-xs font-bold">
                  {profileData?.teacherCode || 'TCH'}
                </span>
                <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                  {profileData?.user?.fullName || (loading ? '...' : 'Teacher')}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#0B4D2C] text-[10.5px] font-bold">
                  {profileData?.employmentStatus || 'ACTIVE'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 font-semibold">
                {profileData?.designation} • {profileData?.department}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="px-4 py-2 rounded-xl bg-[#0B4D2C] text-white text-xs font-bold hover:bg-[#13884D] cursor-pointer self-start sm:self-center"
          >
            {editing ? (isBangla ? 'বাতিল করুন' : 'Cancel') : isBangla ? 'প্রোফাইল এডিট' : 'Edit Profile'}
          </button>
        </div>

        {editing && (
          <form onSubmit={handleSaveProfile} className="glass-3d-bento rounded-[26px] p-5 space-y-3 text-xs">
            <h2 className="text-sm font-extrabold text-[#0B4D2C]">
              {isBangla ? 'ব্যক্তিগত তথ্য ও ঠিকানা হালনাগাদ' : 'Update Contact & Address'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'ফোন নাম্বার' : 'Phone'}</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'ইমেইল' : 'Email'}</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'ঠিকানা' : 'Address'}</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
                />
              </div>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">{isBangla ? 'পরিচিতি / বায়ো' : 'Bio'}</label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white outline-none focus:border-[#0B4D2C]"
              />
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="px-5 py-2.5 rounded-xl bg-[#0B4D2C] text-white font-bold hover:bg-[#13884D] cursor-pointer disabled:opacity-50"
            >
              {savingProfile ? (isBangla ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : isBangla ? 'তথ্য সংরক্ষণ করুন' : 'Save Profile'}
            </button>
          </form>
        )}

        {/* Personal Details */}
        <div className="glass-3d-bento rounded-[26px] p-5 space-y-3 text-xs">
          <h2 className="text-sm font-extrabold text-[#0B4D2C]">
            {isBangla ? 'ব্যক্তিগত ও প্রাতিষ্ঠানিক তথ্য' : 'Personal & Institutional Info'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-[#F3F7F5] border border-emerald-100">
              <span className="text-slate-500 block">{isBangla ? 'ফোন নাম্বার' : 'Phone'}</span>
              <strong className="text-slate-900 font-numeric">{profileData?.user?.phone || '—'}</strong>
            </div>
            <div className="p-3 rounded-xl bg-[#F3F7F5] border border-emerald-100">
              <span className="text-slate-500 block">{isBangla ? 'ইমেইল' : 'Email'}</span>
              <strong className="text-slate-900">{profileData?.user?.email || '—'}</strong>
            </div>
            <div className="p-3 rounded-xl bg-[#F3F7F5] border border-emerald-100 sm:col-span-2">
              <span className="text-slate-500 block">{isBangla ? 'ঠিকানা' : 'Address'}</span>
              <strong className="text-slate-900">{profileData?.address || (isBangla ? 'সংযুক্ত করা হয়নি' : 'Not set')}</strong>
            </div>
            {profileData?.bio && (
              <div className="p-3 rounded-xl bg-[#F3F7F5] border border-emerald-100 sm:col-span-2">
                <span className="text-slate-500 block">{isBangla ? 'পরিচিতি' : 'Bio'}</span>
                <p className="text-slate-800 mt-0.5">{profileData.bio}</p>
              </div>
            )}
          </div>
        </div>

        {/* Assigned Subjects */}
        <div className="glass-3d-bento rounded-[26px] p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-[#0B4D2C]">
            {isBangla ? 'আমার নির্ধারিত বিষয়সমূহ' : 'My Assigned Subjects'}
          </h2>
          {uniqueSubjects.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center bg-[#F3F7F5] rounded-xl">
              {isBangla ? 'এখনো কোনো বিষয় নির্ধারিত হয়নি।' : 'No subjects assigned yet.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {uniqueSubjects.map((sub: any) => (
                <div key={sub.id} className="p-3 rounded-xl bg-[#F3F7F5] border border-emerald-100 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-slate-900">{isBangla ? sub.nameBn || sub.name : sub.name}</p>
                    <p className="text-[11px] text-slate-500 font-mono">{sub.code}</p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#0B4D2C] font-bold text-[10.5px]">
                    {isBangla ? 'সক্রিয়' : 'Active'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Clean Sign Out Button (matching Student Profile) */}
        <button
          type="button"
          onClick={() => logout()}
          className="w-full py-3 rounded-2xl border border-rose-200 bg-rose-50/90 text-rose-700 text-xs font-extrabold hover:bg-rose-100 active:scale-[0.99] transition cursor-pointer"
        >
          {isBangla ? 'লগআউট করুন' : 'Sign Out'}
        </button>
      </div>
    </DashboardShell>
  );
}
