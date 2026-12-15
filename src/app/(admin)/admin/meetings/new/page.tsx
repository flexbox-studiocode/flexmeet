"use client";

import React, { Suspense, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Calendar, Check, Clock, Users } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  FormField,
  SelectInput,
  TextInput,
} from "@/components/ui/FormControls";
import { Modal } from "@/components/ui/Modal";
import { useFlexMeet } from "@/context/FlexMeetContext";
import { generateRecurringOccurrences } from "@/lib/recurrence";
import { isPastJakartaDate, jakartaTodayIso } from "@/lib/datetime";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import type { RecurrenceFrequency } from "@/lib/types";

function CreateMeetingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode =
    searchParams.get("type") === "recurring" ? "recurring" : "one-time";

  const { state, createOneTimeMeeting, createRecurringSeries, showToast, refresh } =
    useFlexMeet();

  const today = jakartaTodayIso();

  const activeMembers = useMemo(
    () =>
      state.users.filter(
        (u) => u.role === "member" && u.accountStatus === "active"
      ),
    [state.users]
  );

  const [mode, setMode] = useState<"one-time" | "recurring">(initialMode);
  const [step, setStep] = useState<"form" | "preview">("form");
  const [rosterModalOpen, setRosterModalOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState("");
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
  const rosterEditedRef = useRef(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const filteredMembers = useMemo(() => {
    const q = rosterQuery.trim().toLowerCase();
    if (!q) return activeMembers;
    return activeMembers.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.memberCode ?? "").toLowerCase().includes(q)
    );
  }, [activeMembers, rosterQuery]);

  const weeklyWeekdayLabel = useMemo(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "Sabtu";
    const [y, mo, d] = date.split("-").map(Number);
    const weekday = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
    const names = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    return names[weekday] ?? "Sabtu";
  }, [date]);

  const handleModeSwitch = (next: "one-time" | "recurring") => {
    setMode(next);
    setStep("form");
    setFormError(null);
  };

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
    ]
  );

  const validateBase = (): boolean => {
    if (title.trim().length < 3) {
      setFormError("Nama pertemuan minimal 3 karakter.");
      return false;
    }
    if (!date) {
      setFormError("Tanggal pertemuan wajib diisi.");
      return false;
    }
    if (isPastJakartaDate(date)) {
      setFormError("Tanggal pertemuan tidak boleh di masa lampau.");
      return false;
    }
    if (mode === "recurring" && endDate && endDate < date) {
      setFormError("Tanggal akhir harus sama dengan atau setelah tanggal mulai.");
      return false;
    }
    if (!startTime || !endTime) {
      setFormError("Waktu mulai dan waktu selesai wajib diisi.");
      return false;
    }
    if (endTime <= startTime) {
      setFormError("Waktu selesai harus setelah waktu mulai.");
      return false;
    }
    if (!checkinOpenTime || !checkinCloseTime) {
      setFormError("Waktu buka dan tutup check-in wajib diisi.");
      return false;
    }
    if (checkinCloseTime <= checkinOpenTime) {
      setFormError("Waktu tutup check-in harus setelah waktu buka.");
      return false;
    }
    if (!lateAfterTime) {
      setFormError("Batas terlambat wajib diisi.");
      return false;
    }
    if (lateAfterTime < checkinOpenTime || lateAfterTime > checkinCloseTime) {
      setFormError("Batas terlambat harus berada di dalam jendela check-in.");
      return false;
    }
    if (selectedIds.length === 0) {
      setFormError("Pilih minimal 1 peserta untuk pertemuan.");
      return false;
    }
    setFormError(null);
    return true;
  };

  const recoverFromAuthError = async (err: unknown) => {
    // A stale browser identity (e.g. a second tab logged in as a member) is
    // reported by the server as 401/403; re-read the real session so the UI
    // stops showing an admin shell that the cookie no longer backs.
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
      await refresh();
    }
    setFormError(apiErrorMessage(err));
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !validateBase()) return;

    if (mode === "recurring") {
      if (occurrences.length === 0) {
        setFormError("Rentang tanggal tidak menghasilkan jadwal pertemuan.");
        return;
      }
      setStep("preview");
      return;
    }

    setSaving(true);
    try {
      await createOneTimeMeeting({
        title,
        description,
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
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSeries = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const { meetings } = await createRecurringSeries({
        title,
        description,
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
      showToast(
        "Seri berulang disimpan",
        `${meetings.length} pertemuan berhasil dijadwalkan.`
      );
      router.push("/admin/meetings");
    } catch (err) {
      await recoverFromAuthError(err);
      setStep("form");
    } finally {
      setSaving(false);
    }
  };

  const toggleParticipant = (id: string) => {
    rosterEditedRef.current = true;
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  // Figma 1:1233 — Pratinjau seri
  if (step === "preview") {
    const visibleRows = occurrences.slice(0, 4);
    const remainingRows = occurrences.slice(4);
    const freqLabel =
      frequency === "weekly" ? `Setiap ${weeklyWeekdayLabel}` : "Setiap bulan";

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
            Pratinjau seri
          </h1>
          <p className="mt-1 text-[14px] text-[#4a5d7a]">
            Tinjau jadwal yang akan dibuat sebelum menyimpan seri.
          </p>
        </div>

        <Card className="flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-[20px] font-bold text-[#162644]">{title}</h2>
            <p className="mt-1 text-[13px] text-[#4a5d7a]">
              {freqLabel} · {startTime.replace(":", ".")}–
              {endTime.replace(":", ".")} WIB · {occurrences.length} pertemuan
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setStep("form")}
          >
            Ubah pengaturan
          </Button>
        </Card>

        <Card className="overflow-hidden">
          <div className="px-6 py-4">
            <h2 className="text-[18px] font-bold text-[#162644]">
              Jadwal yang akan dibuat
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left">
              <thead>
                <tr className="h-[41px] bg-[#e8eff9] text-[12px] font-bold text-[#4a5d7a]">
                  <th className="px-6 font-bold">Tanggal</th>
                  <th className="px-4 font-bold">Waktu</th>
                  <th className="px-4 font-bold">Jendela check-in</th>
                  <th className="px-6 font-bold">Peserta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#d8e2f2] text-[13.5px]">
                {visibleRows.map((occ) => (
                  <tr key={occ.dateStr} className="h-[60px] bg-white">
                    <td className="px-6 font-bold text-[#162644]">
                      {occ.dateLabel}
                    </td>
                    <td className="px-4 text-[#4a5d7a]">
                      {occ.timeRangeLabel}
                    </td>
                    <td className="px-4 text-[#4a5d7a]">
                      {occ.checkinWindowLabel}
                    </td>
                    <td className="px-6 font-bold text-[#2052a0]">
                      {occ.participantCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <p className="text-[13px] text-[#4a5d7a]">
            {remainingRows.length > 0
              ? `${remainingRows.length} jadwal berikutnya · ${remainingRows
                  .map((r) => r.dateLabel.replace(/^[^,]+,\s*/, ""))
                  .join(", ")}`
              : `Total ${occurrences.length} pertemuan siap dijadwalkan.`}
          </p>
          <Button
            onClick={handleSaveSeries}
            disabled={saving}
            className="min-w-[160px]"
          >
            {saving ? "Menyimpan..." : "Simpan seri"}
          </Button>
        </div>
      </div>
    );
  }

  // Figma 1:1051 (Buat pertemuan) & 1:1138 (Buat seri berulang)
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[31px] font-bold leading-tight tracking-[-0.02em] text-[#162644]">
          {mode === "recurring" ? "Buat seri berulang" : "Buat pertemuan"}
        </h1>
        <p className="mt-1 text-[14px] text-[#4a5d7a]">
          Tentukan jadwal, peserta, dan aturan kehadiran.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_310px] lg:items-start">
        <Card className="p-6">
          <h2 className="text-[18px] font-bold text-[#162644]">
            Detail pertemuan
          </h2>

          {/* Segmented Switch */}
          <div className="mt-4 inline-flex gap-2">
            <button
              type="button"
              onClick={() => handleModeSwitch("one-time")}
              className={`h-[40px] rounded-[8px] px-6 text-[13px] font-bold transition-colors cursor-pointer ${
                mode === "one-time"
                  ? "bg-[#183a71] text-white"
                  : "border border-[#d8e2f2] bg-white text-[#162644] hover:bg-[#f7faff]"
              }`}
            >
              Satu kali
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch("recurring")}
              className={`h-[40px] rounded-[8px] px-6 text-[13px] font-bold transition-colors cursor-pointer ${
                mode === "recurring"
                  ? "bg-[#183a71] text-white"
                  : "border border-[#d8e2f2] bg-white text-[#162644] hover:bg-[#f7faff]"
              }`}
            >
              Berulang
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="mt-4 rounded-[8px] border border-[#d8e2f2] bg-[#eaf0f9] px-4 py-3 text-[13px] text-[#162644]"
            >
              {formError}
            </div>
          )}

          <form onSubmit={handleSubmitForm} noValidate className="mt-5 space-y-4">
            <FormField label="Nama pertemuan" htmlFor="mtg-title">
              <TextInput
                id="mtg-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </FormField>

            <FormField label="Deskripsi" htmlFor="mtg-desc">
              <TextInput
                id="mtg-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </FormField>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                label={mode === "recurring" ? "Mulai pada" : "Tanggal"}
                htmlFor="mtg-date"
              >
                <TextInput
                  id="mtg-date"
                  type="date"
                  value={date}
                  min={today}
                  onChange={(e) => setDate(e.target.value)}
                  rightIcon={<Calendar className="h-4 w-4" />}
                />
              </FormField>

              <FormField label="Waktu pertemuan" htmlFor="mtg-start">
                <div className="grid grid-cols-2 gap-2">
                  <TextInput
                    id="mtg-start"
                    type="time"
                    aria-label="Waktu mulai"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                  <TextInput
                    type="time"
                    aria-label="Waktu selesai"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </div>
              </FormField>
            </div>

            {mode === "recurring" && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label="Pengulangan" htmlFor="mtg-freq">
                  <SelectInput
                    id="mtg-freq"
                    value={frequency}
                    onChange={(e) =>
                      setFrequency(e.target.value as RecurrenceFrequency)
                    }
                  >
                    <option value="weekly">Setiap 1 minggu · {weeklyWeekdayLabel}</option>
                    <option value="monthly">Setiap 1 bulan</option>
                  </SelectInput>
                </FormField>

                <FormField
                  label="Tanggal akhir (opsional)"
                  htmlFor="mtg-end-date"
                >
                  <TextInput
                    id="mtg-end-date"
                    type="date"
                    value={endDate}
                    min={date || today}
                    onChange={(e) => setEndDate(e.target.value)}
                    rightIcon={<Calendar className="h-4 w-4" />}
                  />
                </FormField>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Jendela check-in" htmlFor="mtg-open">
                <div className="grid grid-cols-2 gap-2">
                  <TextInput
                    id="mtg-open"
                    type="time"
                    aria-label="Check-in dibuka"
                    value={checkinOpenTime}
                    onChange={(e) => setCheckinOpenTime(e.target.value)}
                  />
                  <TextInput
                    type="time"
                    aria-label="Check-in ditutup"
                    value={checkinCloseTime}
                    onChange={(e) => setCheckinCloseTime(e.target.value)}
                  />
                </div>
              </FormField>

              <FormField label="Terlambat mulai" htmlFor="mtg-late">
                <TextInput
                  id="mtg-late"
                  type="time"
                  value={lateAfterTime}
                  onChange={(e) => setLateAfterTime(e.target.value)}
                  rightIcon={<Clock className="h-4 w-4" />}
                />
              </FormField>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
              <Link href="/admin/meetings">
                <Button variant="secondary" size="sm">
                  Batal
                </Button>
              </Link>
              <Button type="submit" disabled={saving}>
                {mode === "recurring"
                  ? "Pratinjau jadwal"
                  : saving
                    ? "Menyimpan..."
                    : "Simpan pertemuan"}
              </Button>
            </div>
          </form>
        </Card>

        {/* Right Card: Peserta dan streak */}
        <Card className="p-6">
          <h2 className="text-[18px] font-bold text-[#162644]">
            Peserta dan streak
          </h2>

          <p className="mt-4 flex items-center gap-2 text-[13.5px] text-[#4a5d7a]">
            <Users className="h-[16px] w-[16px] text-[#2052a0]" strokeWidth={1.9} />
            <span>{selectedIds.length} anggota aktif dipilih</span>
          </p>

          <Button
            variant="secondary"
            fullWidth
            size="sm"
            className="mt-4 relative"
            onClick={() => setRosterModalOpen(true)}
          >
            <Users className="absolute left-3.5 h-[15px] w-[15px]" strokeWidth={1.9} />
            <span>Tinjau peserta</span>
          </Button>

          <hr className="my-5 border-[#d8e2f2]" />

          <label className="flex cursor-pointer items-start gap-3">
            <button
              type="button"
              role="checkbox"
              aria-checked={countsForStreak}
              onClick={() => setCountsForStreak((v) => !v)}
              className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] transition-colors cursor-pointer ${
                countsForStreak
                  ? "bg-[#bedaff] text-[#2052a0]"
                  : "border border-[#d8e2f2] bg-white text-transparent"
              }`}
            >
              <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
            </button>
            <div>
              <p className="text-[13px] font-bold text-[#162644]">
                Hitung pertemuan dalam streak
              </p>
              <p className="mt-0.5 text-[12px] text-[#4a5d7a]">
                Matikan untuk pertemuan opsional.
              </p>
            </div>
          </label>
        </Card>
      </div>

      {/* Roster Quick Review Modal */}
      <Modal
        open={rosterModalOpen}
        onClose={() => setRosterModalOpen(false)}
        title="Pilih peserta pertemuan"
        description={`${selectedIds.length} dari ${activeMembers.length} anggota aktif dipilih.`}
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={rosterQuery}
            onChange={(e) => setRosterQuery(e.target.value)}
            placeholder="Cari nama atau kode anggota"
            aria-label="Cari anggota"
            className="h-[38px] flex-1 min-w-[200px] rounded-[8px] border border-[#d8e2f2] bg-white px-3 text-[13px] text-[#162644] outline-none focus:border-[#2052a0]"
          />
          <button
            type="button"
            onClick={() => {
              rosterEditedRef.current = true;
              setSelectedIds(activeMembers.map((m) => m.id));
            }}
            className="h-[38px] rounded-[8px] border border-[#d8e2f2] bg-white px-3 text-[12px] font-bold text-[#162644] hover:bg-[#f7faff] cursor-pointer"
          >
            Pilih semua
          </button>
          <button
            type="button"
            onClick={() => {
              rosterEditedRef.current = true;
              setSelectedIds([]);
            }}
            className="h-[38px] rounded-[8px] border border-[#d8e2f2] bg-white px-3 text-[12px] font-bold text-[#162644] hover:bg-[#f7faff] cursor-pointer"
          >
            Hapus pilihan
          </button>
        </div>
        <div className="max-h-[280px] space-y-2 overflow-y-auto pr-1">
          {activeMembers.length === 0 && (
            <p className="rounded-[8px] border border-[#d8e2f2] bg-[#f8fbff] px-3.5 py-3 text-[13px] text-[#4a5d7a]">
              Belum ada anggota aktif yang dapat dipilih.
            </p>
          )}
          {filteredMembers.map((member) => {
            const included = selectedIds.includes(member.id);
            return (
              <div
                key={member.id}
                className="flex items-center justify-between rounded-[8px] border border-[#d8e2f2] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-bold text-[#162644]">
                    {member.name}
                  </p>
                  <p className="text-[11.5px] text-[#4a5d7a]">
                    {member.memberCode || "—"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleParticipant(member.id)}
                  className={`h-[28px] rounded-[5px] px-3 text-[11px] font-bold cursor-pointer ${
                    included
                      ? "bg-[#deebff] text-[#2052a0]"
                      : "bg-[#e8eff9] text-[#4a5d7a]"
                  }`}
                >
                  {included ? "Disertakan" : "Dikecualikan"}
                </button>
              </div>
            );
          })}
        </div>
        <div className="mt-5 flex justify-end">
          <Button size="sm" onClick={() => setRosterModalOpen(false)}>
            Selesai
          </Button>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminNewMeetingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#d8e2f2] border-t-[#183a71]" />
        </div>
      }
    >
      <CreateMeetingContent />
    </Suspense>
  );
}
