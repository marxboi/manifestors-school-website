"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { naira } from "@/lib/format";

type Student = {
  id: string;
  first_name: string;
  last_name: string;
  admission_number: string;
  class_id: string | null;
};

type Session = {
  id: string;
  name: string;
  is_current: boolean;
};

type FeeStructure = {
  id: string;
  name: string;
  amount: number;
  session_id: string;
  class_id: string | null;
  term_id: string | null;
  terms: { name: string } | null;
};

function localToday() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export default function ManualPaymentForm({
  schoolId,
  onSaved,
}: {
  schoolId: string;
  onSaved: () => void;
}) {
  const supabase = useMemo(() => createClient(), []);

  const [students, setStudents] = useState<Student[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [fees, setFees] = useState<FeeStructure[]>([]);

  const [studentId, setStudentId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [structureId, setStructureId] = useState("");

  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [paidOn, setPaidOn] = useState(localToday());
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;

    async function loadOptions() {
      setLoading(true);
      setError("");

      const [studentResult, sessionResult, feeResult] = await Promise.all([
        supabase
          .from("students")
          .select("id, first_name, last_name, admission_number, class_id")
          .eq("school_id", schoolId)
          .eq("status", "active")
          .order("last_name"),

        supabase
          .from("academic_sessions")
          .select("id, name, is_current")
          .eq("school_id", schoolId)
          .order("is_current", { ascending: false }),

        supabase
          .from("fee_structures")
          .select(
            "id, name, amount, session_id, class_id, term_id, terms(name)",
          )
          .eq("school_id", schoolId)
          .order("name"),
      ]);

      if (!active) return;

      const loadError =
        studentResult.error || sessionResult.error || feeResult.error;

      if (loadError) {
        setError(
          "Could not load payment options. Please refresh and try again.",
        );
        setLoading(false);
        return;
      }

      setStudents((studentResult.data ?? []) as Student[]);
      setSessions((sessionResult.data ?? []) as Session[]);
      setFees(
        (feeResult.data ?? []).map((fee) => ({
          ...fee,
          terms: Array.isArray(fee.terms) ? fee.terms[0] ?? null : fee.terms,
        })) as FeeStructure[],
      );

      const currentSession = (sessionResult.data ?? []).find(
        (session) => session.is_current,
      );

      if (currentSession) {
        setSessionId(currentSession.id);
      }

      setLoading(false);
    }

    void loadOptions();

    return () => {
      active = false;
    };
  }, [schoolId, supabase]);

  const selectedStudent = students.find((student) => student.id === studentId);

  const applicableFees = fees.filter(
    (fee) =>
      fee.session_id === sessionId &&
      (fee.class_id === null || fee.class_id === selectedStudent?.class_id),
  );

  const selectedFee = applicableFees.find((fee) => fee.id === structureId);

  useEffect(() => {
    setStructureId("");
    setAmount("");
  }, [studentId, sessionId]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!selectedStudent || !selectedFee) {
      setError("Select a student and an applicable fee structure.");
      return;
    }

    if (!amount || Number(amount) <= 0) {
      setError("Enter a valid payment amount.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/admin/fees/payments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          studentId,
          sessionId,
          structureId,
          amount,
          method,
          paidOn,
          reference,
          note,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not record payment.");
      }

      setSuccess(result.message || "Payment successfully recorded.");

      setStudentId("");
      setStructureId("");
      setAmount("");
      setMethod("cash");
      setPaidOn(localToday());
      setReference("");
      setNote("");

      onSaved();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not record payment.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="admin-panel" style={{ padding: 22 }}>
      <div className="panel-heading">
        <div>
          <h2>Record a payment</h2>
          <p>
            Record cash, bank transfer or POS payments against a specific school
            fee.
          </p>
        </div>
      </div>

      {error && (
        <div className="student-error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="student-notice" role="status">
          <CheckCircle2 size={17} /> {success}
        </div>
      )}

      {loading ? (
        <p>
          <Loader2 className="spin" size={18} /> Loading payment options...
        </p>
      ) : (
        <form onSubmit={submit}>
          <div className="student-form-grid">
            <label>
              Student
              <select
                value={studentId}
                onChange={(event) => setStudentId(event.target.value)}
                required
              >
                <option value="">Select student</option>
                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.last_name} {student.first_name} (
                    {student.admission_number})
                  </option>
                ))}
              </select>
            </label>

            <label>
              Academic session
              <select
                value={sessionId}
                onChange={(event) => setSessionId(event.target.value)}
                required
              >
                <option value="">Select session</option>
                {sessions.map((session) => (
                  <option key={session.id} value={session.id}>
                    {session.name}
                    {session.is_current ? " (Current)" : ""}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Fee structure
              <select
                value={structureId}
                onChange={(event) => setStructureId(event.target.value)}
                required
                disabled={!studentId || !sessionId}
              >
                <option value="">Select fee</option>
                {applicableFees.map((fee) => (
                  <option key={fee.id} value={fee.id}>
                    {fee.name}
                    {fee.terms?.name
                      ? ` — ${fee.terms.name}`
                      : " — Whole session"}
                    {" · "}
                    {naira(Number(fee.amount))}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Amount received (₦)
              <input
                type="number"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                min="0.01"
                max="100000000"
                step="0.01"
                required
              />
            </label>

            <label>
              Payment method
              <select
                value={method}
                onChange={(event) => setMethod(event.target.value)}
                required
              >
                <option value="cash">Cash</option>
                <option value="transfer">Bank transfer</option>
                <option value="pos">POS</option>
                <option value="other">Other</option>
              </select>
            </label>

            <label>
              Date paid
              <input
                type="date"
                value={paidOn}
                max={localToday()}
                onChange={(event) => setPaidOn(event.target.value)}
                required
              />
            </label>

            <label>
              Reference / teller number (optional)
              <input
                type="text"
                value={reference}
                maxLength={100}
                onChange={(event) => setReference(event.target.value)}
              />
            </label>

            <label>
              Note (optional)
              <input
                type="text"
                value={note}
                maxLength={300}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
          </div>

          {selectedFee && (
            <p style={{ marginTop: 16 }}>
              Selected fee: <strong>{selectedFee.name}</strong> —{" "}
              {naira(Number(selectedFee.amount))}
            </p>
          )}

          <button
            type="submit"
            className="admin-primary-button"
            disabled={saving || loading || !students.length || !sessions.length}
            style={{ marginTop: 20 }}
          >
            {saving ? (
              <>
                <Loader2 className="spin" size={17} /> Recording...
              </>
            ) : (
              "Record payment"
            )}
          </button>
        </form>
      )}
    </section>
  );
}
