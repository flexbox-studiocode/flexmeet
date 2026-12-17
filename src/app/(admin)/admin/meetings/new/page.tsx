"use client";

import React, { Suspense, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FormField, SelectInput, TextArea, TextInput } from "@/components/ui/FormControls";
import { TimePicker24 } from "@/components/ui/TimePicker24";
import { CheckinTimeline } from "@/components/meetings/CheckinTimeline";
import { MeetingSummary, type MeetingSummaryData } from "@/components/meetings/MeetingSummary";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { generateRecurringOccurrences } from "@/lib/recurrence";
import { jakartaTodayIso } from "@/lib/datetime";
import { validateMeetingSchedule } from "@/lib/meeting-schedule";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import type { RecurrenceFrequency } from "@/lib/types";

type Errors = Partial<
  Record<
    | "title"
    | "description"
    | "location"
    | "date"
    | "startTime"
    | "endTime"
    | "checkinOpenTime"
    | "checkinCloseTime"
    | "lateAfterTime"
    | "endDate"
    | "participants",
    string
  >
>;

const WEEKDAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

function CreateMeetingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode = searchParams.get("type") === "recurring" ? "recurring" : "one-time";

  const { state, createOneTimeMeeting, createRecurringSeries, showToast, refresh } = useFlexMeet();
  const today = jakartaTodayIso();
  const activeMembers = useMemo(
    () => state.users.filter((u) => u.role === "member" && u.accountStatus === "active"),
    [state.users],
  );

  const [mode, setMode] = useState<"one-time" | "recurring">(initialMode);
  const [step, setStep] = useState<"form" | "preview">("form");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [date, setDate] = useState(today);
  const [endDate, setEndDate] = useState("");
  const [frequency, setFrequency] = useState<RecurrenceFrequency>("weekly");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [checkinOpenTime, setCheckinOpenTime] = useState("");
  const [checkinCloseTime, setCheckinCloseTime] = useState("");
  const [lateAfterTime, setLateAfterTime] = useState("");
  const [countsForStreak, setCountsForStreak] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rosterQuery, setRosterQuery] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const submittingRef = useRef(false);

  const filteredMembers = useMemo(() => {
    const q = rosterQuery.trim().toLowerCase();
    if (!q) return activeMembers;
    return activeMembers.filter(
      (m) => m.name.toLowerCase().includes(q) || (m.memberCode ?? "").toLowerCase().includes(q),
    );
  }, [activeMembers, rosterQuery]);

  const weeklyWeekdayLabel = useMemo(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "Sabtu";
    const [y, mo, d] = date.split("-").map(Number);
    return WEEKDAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()] ?? "Sabtu";
  }, [date]);

  const occurrences = useMemo(
    () =>
      generateRecurringOccurrences({
        startDate: date,
        endDate: endDate || undefined,
        frequency,
        interval: 1,
        startTime,
        endTime,
        checkinOpenTime,
        checkinCloseTime,
        lateAfterTime,
        participantCount: selectedIds.length,
        maxOccurrences: 8,
      }),
    [
      date,
      endDate,
      frequency,
      startTime,
      endTime,
      checkinOpenTime,
      checkinCloseTime,
      lateAfterTime,
      selectedIds.length,
    ],
  );

  const summary: MeetingSummaryData = {
    title,
    date,
    startTime,
    endTime,
    checkinOpenTime,
    checkinCloseTime,
    lateAfterTime,
    participantCount: selectedIds.length,
    countsForStreak,
    mode,
    frequency,
    endDate: endDate || undefined,
    occurrenceCount: mode === "recurring" ? occurrences.length : undefined,
  };

  /** Field-level validation. Returns a map so each message sits near its field. */
  const validate = (): Errors => {
    const next: Errors = {};
    if (title.trim().length < 3) next.title = "Nama pertemuan wajib diisi (minimal 3 karakter).";
    if (description.trim().length > 400) next.description = "Deskripsi maksimal 400 karakter.";
    if (location.trim().length > 120) next.location = "Lokasi maksimal 120 karakter.";
    Object.assign(
      next,
      validateMeetingSchedule({
        date,
        startTime,
        endTime,
        checkinOpenTime,
        checkinCloseTime,
        lateAfterTime,
      }),
    );
    if (mode === "recurring" && endDate && endDate < date) {
      next.endDate = "Tanggal akhir harus sama dengan atau setelah tanggal mulai.";
    }
    if (mode === "recurring" && !endDate && occurrences.length === 0) {
      next.endDate = "Rentang tanggal tidak menghasilkan jadwal pertemuan.";
    }
    if (selectedIds.length === 0) next.participants = "Pilih minimal 1 peserta untuk pertemuan.";
    return next;
  };

  const handleModeSwitch = (next: "one-time" | "recurring") => {
    setMode(next);
    setStep("form");
    setErrors({});
    setServerError(null);
  };

  const toggleParticipant = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    setErrors((prev) => ({ ...prev, participants: undefined }));
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || saving) return;
    const next = validate();
    setErrors(next);
    setServerError(null);
    if (Object.keys(next).length > 0) {
      requestAnimationFrame(() => {
        const field = document.querySelector<HTMLElement>('#meeting-form [aria-invalid="true"]');
        field?.focus();
        (document.querySelector('#meeting-form [role="alert"]') ?? field)?.scrollIntoView({
          block: "center",
        });
      });
      return;
    }
    if (mode === "recurring") {
      setStep("preview");
      window.scrollTo(0, 0);
      return;
    }
    await saveOneTime();
  };

  const recoverFromAuthError = async (err: unknown) => {
    // A stale browser identity (e.g. a second tab logged in as a member) is
    // reported by the server as 401/403; re-read the real session so the shell
    // stops showing an admin view the cookie no longer backs.
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
      await refresh();
    }
  };

  const applyServerError = (err: unknown) => {
    if (err instanceof ApiError) {
      if (err.code === "PAST_DATE_NOT_ALLOWED") {
        setErrors((prev) => ({ ...prev, date: apiErrorMessage(err) }));
        return;
      }
      if (err.code === "INVALID_DATE_RANGE") {
        setErrors((prev) => ({ ...prev, endDate: apiErrorMessage(err) }));
        return;
      }
    }
    setServerError(apiErrorMessage(err));
  };

  const saveOneTime = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSaving(true);
    try {
      await createOneTimeMeeting({
        title,
        description,
        location,
        date,
        startTime,
        endTime,
        checkinOpenTime,
        checkinCloseTime,
        lateAfterTime,
        countsForStreak,
        participantIds: selectedIds,
      });
      showToast("Pertemuan berhasil dibuat", title);
      router.push("/admin/meetings");
    } catch (err) {
      await recoverFromAuthError(err);
      applyServerError(err);
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  const handleSaveSeries = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSaving(true);
    try {
      const { meetings } = await createRecurringSeries({
        title,
        description,
        location,
        frequency,
        interval: 1,
        startDate: date,
        endDate: endDate || undefined,
        startTime,
        endTime,
        checkinOpenTime,
        checkinCloseTime,
        lateAfterTime,
        countsForStreak,
        participantIds: selectedIds,
      });
      showToast("Seri berulang disimpan", `${meetings.length} pertemuan berhasil dijadwalkan.`);
      router.push("/admin/meetings");
    } catch (err) {
      await recoverFromAuthError(err);
      setServerError(apiErrorMessage(err));
      setStep("form");
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  // Recurring review step — shows the schedule that will be created.
  if (step === "preview") {
    const visibleRows = occurrences.slice(0, 4);
    const remainingRows = occurrences.slice(4);
    const freqLabel = frequency === "weekly" ? `Setiap ${weeklyWeekdayLabel}` : "Setiap bulan";

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
            Ringkasan seri berulang
          </h1>
          <p className="mt-1 text-[14px] text-fb-ink-secondary">
            Tinjau jadwal yang akan dibuat sebelum menyimpan seri.
          </p>
        </div>

        {serverError && (
          <div
            role="alert"
            className="rounded-[8px] border border-[#f0c7c7] bg-[#fdf2f2] px-4 py-3 text-[13px] text-[#9f2d2d]"
          >
            {serverError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_340px] lg:items-start">
          <Card className="overflow-hidden">
            <div className="px-6 py-4">
              <h2 className="text-[18px] font-bold text-fb-ink">Jadwal yang akan dibuat</h2>
              <p className="mt-1 text-[13px] text-fb-ink-secondary">
                {freqLabel} · {occurrences.length} pertemuan
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left">
                <thead>
                  <tr className="h-[41px] bg-fb-slate-soft text-[12px] font-bold text-fb-ink-secondary">
                    <th className="px-6 font-bold">Tanggal</th>
                    <th className="px-4 font-bold">Waktu</th>
                    <th className="px-4 font-bold">Jendela check-in</th>
                    <th className="px-6 font-bold">Peserta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-fb-border text-[13.5px]">
                  {visibleRows.map((occ) => (
                    <tr key={occ.dateStr} className="h-[60px] bg-white">
                      <td className="px-6 font-bold text-fb-ink">{occ.dateLabel}</td>
                      <td className="px-4 text-fb-ink-secondary">{occ.timeRangeLabel}</td>
                      <td className="px-4 text-fb-ink-secondary">{occ.checkinWindowLabel}</td>
                      <td className="px-6 font-bold text-fb-blue">{occ.participantCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {remainingRows.length > 0 && (
              <p className="border-t border-fb-border px-6 py-3 text-[12.5px] text-fb-ink-secondary">
                {remainingRows.length} jadwal berikutnya ·{" "}
                {remainingRows.map((r) => r.dateLabel.replace(/^[^,]+,\s*/, "")).join(", ")}
              </p>
            )}
          </Card>

          <Card className="p-4 sm:p-6">
            <h2 className="text-[18px] font-bold text-fb-ink">Ringkasan</h2>
            <div className="mt-3">
              <MeetingSummary data={summary} />
            </div>
          </Card>
        </div>

        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <p className="text-[13px] text-fb-ink-secondary">
            Pastikan jadwal sudah benar sebelum menyimpan.
          </p>
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => setStep("form")} disabled={saving}>
              Ubah pengaturan
            </Button>
            <Button onClick={handleSaveSeries} disabled={saving} className="min-w-[160px]">
              {saving ? "Menyimpan..." : "Simpan seri"}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-fb-ink">
          {mode === "recurring" ? "Buat seri berulang" : "Buat pertemuan"}
        </h1>
      </div>

      {serverError && (
        <div
          role="alert"
          className="rounded-[8px] border border-[#f0c7c7] bg-[#fdf2f2] px-4 py-3 text-[13px] text-[#9f2d2d]"
        >
          {serverError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_350px] xl:items-start">
        <div className="space-y-5">
          <Card className="p-4 sm:p-6">
            <h2 className="text-[18px] font-bold text-fb-ink">Jenis pertemuan</h2>

            <div className="mt-3 inline-flex gap-1 rounded-xl bg-fb-slate-soft p-1">
              {(["one-time", "recurring"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => handleModeSwitch(value)}
                  className={`h-[40px] rounded-[8px] px-4 text-[14px] font-bold transition-colors cursor-pointer ${
                    mode === value
                      ? "bg-white text-fb-blue shadow-sm"
                      : "text-fb-ink-secondary hover:text-fb-blue"
                  }`}
                >
                  {value === "one-time" ? "Satu kali" : "Berulang"}
                </button>
              ))}
            </div>

            <form id="meeting-form" onSubmit={handleSubmitForm} noValidate className="mt-5 space-y-4">
              <FormField label="Nama pertemuan" htmlFor="mtg-title" required error={errors.title}>
                <TextInput
                  id="mtg-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  aria-invalid={Boolean(errors.title)}
                  placeholder="Contoh: Sync Tim Mingguan"
                />
              </FormField>

              <details open={!!(errors.description || errors.location)} className="space-y-3">
                <summary className="cursor-pointer py-2 text-sm font-semibold text-fb-blue">
                  Lokasi dan deskripsi (opsional)
                </summary>
                <FormField label="Lokasi" htmlFor="mtg-location" error={errors.location}>
                  <TextInput
                    id="mtg-location"
                    aria-invalid={Boolean(errors.location)}
                    placeholder="Ruangan atau tautan"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    rightIcon={<MapPin className="h-4 w-4" />}
                  />
                </FormField>
                <FormField label="Deskripsi" htmlFor="mtg-desc" error={errors.description}>
                  <TextArea
                    id="mtg-desc"
                    aria-invalid={Boolean(errors.description)}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="min-h-[80px]"
                  />
                </FormField>
              </details>

              <hr className="border-fb-border" />
              <h2 className="text-[18px] font-bold text-fb-ink">Jadwal</h2>
              <p className="text-[13px] text-fb-ink-secondary">
                Semua waktu memakai format 24 jam (WIB).
              </p>

              <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 min-[380px]:[&>div:first-child]:col-span-full sm:grid-cols-3 sm:[&>div:first-child]:col-span-1">
                <FormField
                  label={mode === "recurring" ? "Mulai pada" : "Tanggal"}
                  htmlFor="mtg-date"
                  required
                  error={errors.date}
                >
                  <TextInput
                    id="mtg-date"
                    aria-invalid={Boolean(errors.date)}
                    type="date"
                    value={date}
                    min={today}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </FormField>
                <FormField
                  label="Waktu mulai"
                  htmlFor="mtg-start"
                  required
                  error={errors.startTime}
                  hint="Contoh 09:00 WIB."
                >
                  <TimePicker24
                    id="mtg-start"
                    aria-label="Waktu mulai"
                    value={startTime}
                    onChange={setStartTime}
                    aria-invalid={Boolean(errors.startTime)}
                  />
                </FormField>
                <FormField
                  label="Waktu selesai"
                  htmlFor="mtg-end"
                  required
                  error={errors.endTime}
                  hint="Harus pada hari yang sama."
                >
                  <TimePicker24
                    id="mtg-end"
                    aria-label="Waktu selesai"
                    value={endTime}
                    onChange={setEndTime}
                    aria-invalid={Boolean(errors.endTime)}
                  />
                </FormField>
              </div>

              {mode === "recurring" && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField label="Pengulangan" htmlFor="mtg-freq">
                    <SelectInput
                      id="mtg-freq"
                      value={frequency}
                      onChange={(e) => setFrequency(e.target.value as RecurrenceFrequency)}
                    >
                      <option value="weekly">Setiap 1 minggu · {weeklyWeekdayLabel}</option>
                      <option value="monthly">Setiap 1 bulan</option>
                    </SelectInput>
                  </FormField>
                  <FormField
                    label="Tanggal akhir (opsional)"
                    htmlFor="mtg-end-date"
                    error={errors.endDate}
                    hint="Kosongkan untuk 8 jadwal pertama."
                  >
                    <TextInput
                      id="mtg-end-date"
                      aria-invalid={Boolean(errors.endDate)}
                      type="date"
                      value={endDate}
                      min={date || today}
                      onChange={(e) => setEndDate(e.target.value)}
                    />
                  </FormField>
                </div>
              )}

              <hr className="border-fb-border" />
              <h2 className="text-[18px] font-bold text-fb-ink">Waktu check-in</h2>

              <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 min-[380px]:[&>div:first-child]:col-span-full sm:grid-cols-3 sm:[&>div:first-child]:col-span-1">
                <FormField
                  label="Buka check-in"
                  htmlFor="mtg-open"
                  required
                  error={errors.checkinOpenTime}
                  hint="Peserta mulai boleh check-in."
                >
                  <TimePicker24
                    id="mtg-open"
                    aria-label="Buka check-in"
                    value={checkinOpenTime}
                    onChange={setCheckinOpenTime}
                    aria-invalid={Boolean(errors.checkinOpenTime)}
                  />
                </FormField>
                <FormField
                  label="Batas keterlambatan"
                  htmlFor="mtg-late"
                  required
                  error={errors.lateAfterTime}
                  hint="Setelah jam ini, kehadiran dicatat terlambat."
                >
                  <TimePicker24
                    id="mtg-late"
                    aria-label="Batas keterlambatan"
                    value={lateAfterTime}
                    onChange={setLateAfterTime}
                    aria-invalid={Boolean(errors.lateAfterTime)}
                  />
                </FormField>
                <FormField
                  label="Tutup check-in"
                  htmlFor="mtg-close"
                  required
                  error={errors.checkinCloseTime}
                  hint="Tutup otomatis, paling lambat saat rapat selesai."
                >
                  <TimePicker24
                    id="mtg-close"
                    aria-label="Tutup check-in"
                    value={checkinCloseTime}
                    onChange={setCheckinCloseTime}
                    aria-invalid={Boolean(errors.checkinCloseTime)}
                  />
                </FormField>
              </div>

              <CheckinTimeline
                startTime={startTime}
                endTime={endTime}
                checkinOpenTime={checkinOpenTime}
                checkinCloseTime={checkinCloseTime}
                lateAfterTime={lateAfterTime}
              />
              <hr className="border-fb-border" />
              <h2 className="text-[18px] font-bold text-fb-ink">Peserta</h2>
              <p className="text-[13px] text-fb-ink-secondary">
                {activeMembers.length} anggota aktif tersedia.
              </p>
              {errors.participants && (
                <p role="alert" className="text-[12px] font-medium text-[#9f2d2d]">
                  {errors.participants}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  aria-invalid={Boolean(errors.participants)}
                  value={rosterQuery}
                  onChange={(e) => setRosterQuery(e.target.value)}
                  placeholder="Cari nama atau kode anggota"
                  aria-label="Cari anggota"
                  className="min-h-[44px] min-w-[200px] flex-1 rounded-[8px] border border-fb-border bg-white px-3 text-[13px] text-fb-ink outline-none focus:border-fb-blue"
                />
                <button
                  type="button"
                  disabled={!filteredMembers.length}
                  onClick={() => {
                    setSelectedIds((prev) => [
                      ...new Set([...prev, ...filteredMembers.map((m) => m.id)]),
                    ]);
                    setErrors((prev) => ({ ...prev, participants: undefined }));
                  }}
                  className="min-h-[44px] rounded-[8px] border border-fb-border bg-white px-3 text-[12px] font-bold text-fb-ink hover:bg-slate-50 cursor-pointer"
                >
                  Pilih semua hasil pencarian
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="min-h-[44px] rounded-[8px] border border-fb-border bg-white px-3 text-[12px] font-bold text-fb-ink hover:bg-slate-50 cursor-pointer"
                >
                  Hapus semua pilihan
                </button>
              </div>

              <p className="text-[13px] font-bold text-fb-blue">{selectedIds.length} peserta dipilih</p>

              <div className="grid max-h-[280px] gap-1 sm:grid-cols-2 overflow-y-auto rounded-[10px] border border-fb-border p-2">
                {activeMembers.length === 0 && (
                  <p className="rounded-[8px] bg-slate-50 px-3.5 py-3 text-[13px] text-fb-ink-secondary">
                    Belum ada anggota aktif yang dapat dipilih.
                  </p>
                )}
                {activeMembers.length > 0 && !filteredMembers.length && (
                  <p role="status" className="p-3 text-sm">
                    Tidak ada anggota yang cocok.
                  </p>
                )}
                {filteredMembers.map((member) => {
                  const included = selectedIds.includes(member.id);
                  return (
                    <label
                      key={member.id}
                      className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 hover:bg-fb-bg has-checked:bg-fb-blue-soft"
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <input
                          type="checkbox"
                          checked={included}
                          onChange={() => toggleParticipant(member.id)}
                          className="h-[18px] w-[18px] shrink-0 accent-fb-navy"
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-[13.5px] font-bold text-fb-ink">
                            {member.name}
                          </span>
                          <span className="block text-[11.5px] text-fb-ink-secondary">
                            {member.memberCode || "—"}
                          </span>
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </form>
          </Card>
        </div>

        <aside className="min-w-0 xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:overflow-y-auto">
          <Card className="p-4 sm:p-6">
            <h2 className="text-xl font-bold">Ringkasan</h2>
            <div className="mt-3">
              <MeetingSummary data={summary} />
            </div>
            <div className="mt-3 border-t border-fb-border pt-4">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={countsForStreak}
                  onChange={(e) => setCountsForStreak(e.target.checked)}
                  className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-fb-navy"
                />
                <span>
                  <span className="block text-[13px] font-bold text-fb-ink">
                    Hitung pertemuan dalam streak
                  </span>
                  <span className="mt-0.5 block text-[12px] text-fb-ink-secondary">
                    Matikan untuk pertemuan opsional.
                  </span>
                </span>
              </label>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link className="action-alt" href="/admin/meetings">
                Batal
              </Link>
              <Button className="flex-1" form="meeting-form" type="submit" disabled={saving}>
                {mode === "recurring" ? "Tinjau jadwal" : saving ? "Menyimpan..." : "Simpan pertemuan"}
              </Button>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}

export default function AdminNewMeetingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-fb-border border-t-fb-navy" />
        </div>
      }
    >
      <CreateMeetingContent />
    </Suspense>
  );
}
