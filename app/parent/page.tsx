"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { AvatarPicker } from "@/components/AvatarPicker";
import { CoverImage } from "@/components/CoverImage";
import { Button, Field, formatDate, inputClass, Sheet, Stars } from "@/components/ui";
import { signOut } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase";
import { useAllRecordsByStatus, useMembers, useOwnerUid } from "@/lib/hooks";
import {
  addChild,
  applyRestore,
  approveRecord,
  changePin,
  loadEverything,
  parseBackup,
  planRestore,
  type RestorePlan,
  createInvite,
  leaveFamily,
  changeEmail,
  changePassword,
  deleteAccount,
  planAccountDeletion,
  transferOwnership,
  type DeletePlan,
  removeMember,
  resetChild,
  settleRewards,
  setStartingBooks,
  type Invite,
  rejectRecord,
  spendPoints,
  updateChild,
  updateRewardRule,
  verifyPin,
} from "@/lib/repo";
import type { Child, ReadingRecord } from "@/lib/types";
import { nextGoal } from "@/lib/rewards";
import { disablePush, enablePush, myPushToken, pushSupport, type PushSupport } from "@/lib/client/push";
import { backupFileName, booksCsv, pointsCsv } from "@/lib/export";
import { saveFile } from "@/lib/client/save";

export default function ParentPage() {
  const { parentUnlocked } = useApp();
  return parentUnlocked ? <ParentMenu /> : <PinGate />;
}

function PinGate() {
  const { unlockParent } = useApp();
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (await verifyPin(pin)) unlockParent();
    else {
      setError(true);
      setPin("");
    }
  }

  return (
    <main className="mx-auto max-w-sm space-y-5 p-6 pt-16 text-center">
      <p className="text-5xl" aria-hidden>🔒</p>
      <h1 className="text-2xl font-extrabold">부모 메뉴</h1>
      <p className="text-sky-ink/70">부모 비밀번호 4자리를 입력해주세요.</p>
      <form onSubmit={submit} className="space-y-3">
        <input
          className={`${inputClass} text-center text-2xl tracking-[0.5em]`}
          type="password"
          inputMode="numeric"
          maxLength={4}
          value={pin}
          onChange={(e) => {
            setError(false);
            setPin(e.target.value.replace(/\D/g, ""));
          }}
          aria-label="부모 비밀번호"
          autoComplete="current-password"
          autoFocus
        />
        {error && <p className="font-semibold text-berry">비밀번호가 달라요.</p>}
        <Button type="submit" className="w-full" disabled={pin.length !== 4}>
          열기
        </Button>
      </form>
    </main>
  );
}

function ParentMenu() {
  const { lockParent, kids, settings, toast } = useApp();
  // 예전 버전에서 빠진 보상이 있으면 부모 메뉴를 열 때 채워준다 (같은 구간은 한 번만)
  const kidIds = kids.map((k) => k.id).join(",");
  useEffect(() => {
    let alive = true;
    (async () => {
      const paid: string[] = [];
      for (const k of kids) {
        const due = await settleRewards(k.id).catch(() => []);
        if (due.length) paid.push(`${kids.length > 1 ? `${k.nickname} ` : ""}${due.at(-1)}권`);
      }
      if (alive && paid.length) {
        toast(`🎉 빠졌던 보상을 지급했어요: ${paid.join(", ")} 달성 (+${settings.rewardPoints.toLocaleString()}P씩)`);
      }
    })();
    return () => {
      alive = false;
    };
    // 아이 목록이 바뀔 때만 다시 확인
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kidIds]);
  return (
    <main className="space-y-6 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">부모 메뉴</h1>
        <Button variant="secondary" onClick={lockParent} className="px-4 py-2 text-sm">
          🔒 잠그기
        </Button>
      </div>
      <ApprovalSection />
      <NotifySection />
      <SpendSection />
      <RuleSection />
      <ExportSection />
      <ProfileSection />
      <PinSection />
      <ResetSection />
      <AccountSection />
      <MyAccountSection />
    </main>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl bg-white p-5 shadow-sm">
      <h2 className="mb-4 text-lg font-extrabold">{title}</h2>
      {children}
    </section>
  );
}

function KidTag({ kid }: { kid: Child | undefined }) {
  if (!kid) return null;
  return (
    <span className="inline-block rounded-full bg-sky-soft px-2 py-0.5 text-xs font-bold text-sky-deep">
      {kid.avatar} {kid.nickname}
    </span>
  );
}

function NotifySection() {
  const { familyId, toast } = useApp();
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    pushSupport().then((s) => {
      setSupport(s);
      setOn(!!myPushToken() && typeof Notification !== "undefined" && Notification.permission === "granted");
    });
  }, []);

  if (!support || support === "not-configured") return null;
  return (
    <Card title="🔔 새 책 알림">
      {support === "needs-install" && (
        <p className="text-sm text-sky-ink/70">아이폰은 사파리 <b>공유 → 홈 화면에 추가</b>로 설치한 앱에서만 알림을 받을 수 있어요. 홈 화면의 Sky Library 아이콘으로 열어서 여기서 켜주세요.</p>
      )}
      {support === "unsupported" && <p className="text-sm text-sky-ink/70">이 브라우저는 알림을 지원하지 않아요. 크롬이나 삼성 인터넷으로 열어주세요.</p>}
      {support === "ok" && (
        <>
          <p className="mb-3 text-sm text-sky-ink/70">
            {on ? "이 폰으로 알림이 와요. 아이가 책을 올리면 바로 알려드려요." : "켜 두면 아이가 책을 올릴 때 이 폰으로 알림이 와요. 엄마·아빠 폰에서 각각 켜주세요."}
          </p>
          <Button
            variant={on ? "secondary" : "primary"}
            className="w-full"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                if (on) {
                  await disablePush(familyId);
                  setOn(false);
                  toast("이 폰의 알림을 껐어요.");
                } else {
                  await enablePush(familyId);
                  setOn(true);
                  toast("이 폰에서 새 책 알림을 받아요.");
                }
              } catch (err) {
                setError(err instanceof Error ? err.message : "알림을 켜지 못했어요.");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "잠시만요…" : on ? "이 폰에서 알림 끄기" : "이 폰에서 알림 받기"}
          </Button>
          {error && <p className="mt-2 text-sm font-semibold text-berry">{error}</p>}
        </>
      )}
    </Card>
  );
}

function ApprovalSection() {
  const { toast, settings, kids } = useApp();
  const kidOf = (id: string) => kids.find((k) => k.id === id);
  const many = kids.length > 1;
  const pending = useAllRecordsByStatus("pending")?.sort((a, b) => a.createdAt - b.createdAt);
  const rejected = useAllRecordsByStatus("rejected")?.sort((a, b) => (b.decidedAt ?? 0) - (a.decidedAt ?? 0));

  async function approve(r: ReadingRecord) {
    let milestones;
    try {
      milestones = await approveRecord(r.id);
    } catch {
      return toast("인정하지 못했어요. 인터넷 연결을 확인해주세요.");
    }
    if (milestones.length) {
      const total = milestones.reduce((s, m) => s + m.points, 0);
      const who = many ? `${kidOf(r.childId)?.nickname ?? ""} ` : "";
      toast(`🎉 ${who}${milestones.at(-1)!.threshold}권 달성! ${total.toLocaleString()}P를 지급했어요.`);
    } else {
      toast(`‘${r.title}’ 인정 완료`);
    }
  }

  const [bulk, setBulk] = useState(false);
  async function approveAll(list: ReadingRecord[]) {
    if (!confirm(`확인 중인 책 ${list.length}권을 모두 인정할까요?`)) return;
    setBulk(true);
    const reached: number[] = [];
    let done = 0;
    try {
      for (const r of list) {
        const ms = await approveRecord(r.id);
        reached.push(...ms.map((m) => m.threshold));
        done++;
      }
      toast(`${done}권 인정 완료${reached.length ? ` · 🎉 ${reached.at(-1)}권 달성!` : ""}`);
    } catch {
      toast(`${done}권까지 인정했어요. 인터넷 연결을 확인하고 나머지를 다시 해주세요.`);
    } finally {
      setBulk(false);
    }
  }

  return (
    <Card title={`읽음 인정 대기 ${pending?.length ? `(${pending.length})` : ""}`}>
      {pending && pending.length > 1 && (
        <Button className="mb-4 w-full" disabled={bulk} onClick={() => approveAll(pending)}>
          {bulk ? "인정하는 중…" : `✅ 모두 인정 (${pending.length}권)`}
        </Button>
      )}
      {!pending?.length ? (
        <p className="text-sky-ink/65">확인할 책이 없어요.</p>
      ) : (
        <ul className="space-y-4">
          {pending.map((r) => (
            <li key={r.id} className="flex gap-3">
              <div className="aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-lg shadow">
                <CoverImage photo={r.coverPhoto} url={r.coverUrl} title={r.title} />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                {many && <KidTag kid={kidOf(r.childId)} />}
                <p className="font-bold leading-snug">{r.title}</p>
                <p className="text-xs text-sky-ink/60">
                  {r.authors.join(", ")} · {formatDate(r.readDate)}
                </p>
                <Stars value={r.rating} size="text-base" />
                {r.review && <p className="text-sm">“{r.review}”</p>}
                <div className="flex gap-2 pt-1">
                  <Button className="px-4 py-2 text-sm" onClick={() => approve(r)}>
                    인정
                  </Button>
                  <Button variant="danger" className="px-4 py-2 text-sm" onClick={() => rejectRecord(r.id)}>
                    인정 안 함
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-sky-ink/55">
        인정한 책만 권수에 들어가요. {settings.rewardStep}권마다 {settings.rewardPoints.toLocaleString()}P가 자동으로 지급돼요. 다시 읽은 책은 기록만 남고, 학습만화·잡지는 여기서 판단해주세요.
      </p>
      {rejected && rejected.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-semibold text-sky-ink/70">인정하지 않은 책 {rejected.length}권</summary>
          <ul className="mt-2 divide-y divide-sky-main/10">
            {rejected.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span className="truncate">
                  {many && `${kidOf(r.childId)?.nickname ?? ""} · `}
                  {r.title}
                </span>
                <button className="shrink-0 font-bold text-sky-deep" onClick={() => approve(r)}>
                  다시 인정
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}

function SpendSection() {
  const { toast, kids, child: current } = useApp();
  const [childId, setChildId] = useState(current.id);
  const child = kids.find((k) => k.id === childId) ?? current;
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await spendPoints(childId, Number(amount), reason);
      toast(`${kids.length > 1 ? `${child.nickname} ` : ""}${Number(amount).toLocaleString()}P를 사용했어요.`);
      setAmount("");
      setReason("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "처리하지 못했어요.");
    }
  }

  return (
    <Card title="포인트 사용 (가족 보상 교환)">
      {kids.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-2" role="radiogroup" aria-label="누구 포인트">
          {kids.map((k) => (
            <button
              key={k.id}
              type="button"
              role="radio"
              aria-checked={k.id === childId}
              onClick={() => setChildId(k.id)}
              className={`rounded-full px-3 py-1.5 text-sm font-bold ${k.id === childId ? "bg-sky-main text-white" : "bg-sky-soft text-sky-ink/70"}`}
            >
              {k.avatar} {k.nickname}
            </button>
          ))}
        </div>
      )}
      <p className="mb-3 font-semibold">
        {kids.length > 1 && `${child.nickname} `}잔액 ⭐ {child.balance.toLocaleString()}P
      </p>
      <form onSubmit={submit} className="space-y-3">
        <Field label="무엇으로 바꿨나요?">
          <input className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="예: 새 책 한 권, 놀이공원" maxLength={40} />
        </Field>
        <Field label="사용할 포인트">
          <input className={inputClass} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} placeholder="3000" />
        </Field>
        {error && <p className="text-sm font-semibold text-berry">{error}</p>}
        <Button type="submit" variant="sun" className="w-full" disabled={!amount || !reason.trim()}>
          사용하기
        </Button>
      </form>
    </Card>
  );
}

function RuleSection() {
  const { settings, toast } = useApp();
  const [step, setStep] = useState(String(settings.rewardStep));
  const [points, setPoints] = useState(String(settings.rewardPoints));
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await updateRewardRule(Number(step), Number(points));
      toast("보상 규칙을 저장했어요.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장하지 못했어요.");
    }
  }

  return (
    <Card title="보상 규칙">
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="몇 권마다">
            <input className={inputClass} inputMode="numeric" value={step} onChange={(e) => setStep(e.target.value.replace(/\D/g, ""))} />
          </Field>
          <Field label="지급 포인트">
            <input className={inputClass} inputMode="numeric" value={points} onChange={(e) => setPoints(e.target.value.replace(/\D/g, ""))} />
          </Field>
        </div>
        <p className="text-xs text-sky-ink/55">이미 지급한 구간은 다시 지급되지 않아요. 바꾼 규칙은 다음 인정부터 적용돼요.</p>
        {error && <p className="text-sm font-semibold text-berry">{error}</p>}
        <Button type="submit" variant="secondary" className="w-full">
          저장
        </Button>
      </form>
    </Card>
  );
}

function ExportSection() {
  const { toast } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const [plan, setPlan] = useState<RestorePlan | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  async function pickBackup(file: File) {
    setRestoreError(null);
    setBusy("restore");
    try {
      setPlan(await planRestore(parseBackup(await file.text())));
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : "백업 파일을 읽지 못했어요.");
    } finally {
      setBusy(null);
    }
  }

  async function restore(p: RestorePlan) {
    setBusy("restore");
    try {
      await applyRestore(p);
      toast("기록을 되살렸어요.");
      setPlan(null);
    } catch {
      setRestoreError("되살리지 못했어요. 인터넷 연결을 확인하고 다시 해주세요.");
    } finally {
      setBusy(null);
    }
  }

  const planCount = plan ? plan.children.length + plan.records.length + plan.points.length + plan.milestones.length : 0;

  async function run(kind: "books" | "points" | "backup") {
    setBusy(kind);
    try {
      const all = await loadEverything();
      const name = backupFileName(kind);
      const result =
        kind === "books"
          ? await saveFile(name, booksCsv(all.records, all.children), "text/csv")
          : kind === "points"
            ? await saveFile(name, pointsCsv(all.points, all.children), "text/csv")
            : await saveFile(name, JSON.stringify(all), "application/json");
      if (result !== "cancelled") toast(result === "shared" ? "파일을 보냈어요." : `${name} 를 저장했어요.`);
    } catch {
      toast("내보내지 못했어요. 인터넷 연결을 확인해주세요.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card title="기록 내보내기 (백업)">
      <div className="grid gap-2">
        <Button variant="secondary" disabled={!!busy} onClick={() => run("books")}>
          📗 {busy === "books" ? "만드는 중…" : "독서 기록 (엑셀)"}
        </Button>
        <Button variant="secondary" disabled={!!busy} onClick={() => run("points")}>
          ⭐ {busy === "points" ? "만드는 중…" : "포인트 내역 (엑셀)"}
        </Button>
        <Button variant="secondary" disabled={!!busy} onClick={() => run("backup")}>
          💾 {busy === "backup" ? "만드는 중…" : "전체 백업 (표지 사진 포함)"}
        </Button>
      </div>
      <p className="mt-3 text-xs text-sky-ink/55">
        누르면 공유 창이 열려요. 카톡 ‘나에게 보내기’나 구글 드라이브에 저장해 두세요. 한 달에 한 번 정도면 충분해요. 엑셀 파일은 아이별로 읽은 날 순서로 정리돼요. 전체 백업은 나중에 기록을 되살릴 때 쓰는 파일이에요.
      </p>

      <hr className="my-4 border-sky-main/15" />
      <label className={`block cursor-pointer rounded-2xl bg-white px-5 py-3 text-center font-bold text-sky-deep ring-1 ring-sky-main/30 ${busy ? "pointer-events-none opacity-50" : ""}`}>
        📂 {busy === "restore" && !plan ? "파일 확인 중…" : "백업 파일로 복원"}
        <input
          type="file"
          accept=".json,application/json"
          className="sr-only"
          disabled={!!busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) pickBackup(f);
          }}
        />
      </label>
      <p className="mt-2 text-xs text-sky-ink/55">
        💾 전체 백업 파일을 고르면, 지금 책장에 없는 기록만 되살려요. 지금 있는 기록은 지우거나 바꾸지 않아요.
      </p>
      {restoreError && <p className="mt-2 text-sm font-semibold text-berry">{restoreError}</p>}

      {plan && (
        <Sheet title="백업 파일로 복원" onClose={() => setPlan(null)}>
          <p className="text-sm text-sky-ink/70">{new Date(plan.exportedAt).toLocaleString("ko-KR")}에 만든 백업이에요.</p>
          {planCount === 0 ? (
            <p className="mt-4 rounded-2xl bg-sky-soft p-4 font-semibold">되살릴 기록이 없어요. 백업의 기록이 모두 지금 책장에 있어요.</p>
          ) : (
            <>
              <ul className="mt-4 space-y-1 rounded-2xl bg-sky-soft p-4 font-semibold">
                {plan.children.length > 0 && <li>👧 아이 {plan.children.length}명 ({plan.children.map((c) => c.nickname).join(", ")})</li>}
                {plan.records.length > 0 && <li>📚 책 기록 {plan.records.length}권</li>}
                {plan.points.length > 0 && <li>⭐ 포인트 내역 {plan.points.length}건</li>}
                {plan.milestones.length > 0 && <li>🏅 배지 {plan.milestones.length}개</li>}
              </ul>
              <p className="mt-3 text-xs text-sky-ink/60">
                이미 있는 {plan.skipped}개는 건너뛰어요. 되살린 뒤 아이별 권수와 포인트 잔액을 전체 기록으로 다시 맞춰요.
              </p>
            </>
          )}
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setPlan(null)}>
              {planCount === 0 ? "닫기" : "취소"}
            </Button>
            {planCount > 0 && (
              <Button disabled={busy === "restore"} onClick={() => restore(plan)}>
                {busy === "restore" ? "되살리는 중…" : "되살리기"}
              </Button>
            )}
          </div>
        </Sheet>
      )}
    </Card>
  );
}

function ProfileSection() {
  const { kids } = useApp();
  const [adding, setAdding] = useState(false);
  return (
    <Card title={kids.length > 1 ? `아이 프로필 (${kids.length}명)` : "아이 프로필"}>
      <div className="space-y-5">
        {kids.map((k) => (
          <ChildEditor key={k.id} kid={k} />
        ))}
        {adding ? (
          <NewChild onDone={() => setAdding(false)} />
        ) : (
          <Button variant="secondary" className="w-full" onClick={() => setAdding(true)}>
            ➕ 아이 추가하기
          </Button>
        )}
      </div>
    </Card>
  );
}

function ChildEditor({ kid }: { kid: Child }) {
  const { toast } = useApp();
  const [nickname, setNickname] = useState(kid.nickname);
  const [avatar, setAvatar] = useState(kid.avatar);
  const [starting, setStarting] = useState(String(kid.startingBooks ?? 0));
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-3 border-b border-sky-main/10 pb-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        if (!nickname.trim()) return;
        try {
          await updateChild(kid.id, { nickname: nickname.trim(), avatar });
          const n = Number(starting || 0);
          if (n !== (kid.startingBooks ?? 0)) await setStartingBooks(kid.id, n);
          toast("프로필을 저장했어요.");
        } catch (err) {
          setError(err instanceof Error ? err.message : "저장하지 못했어요.");
        }
      }}
    >
      <Field label="이름(별명)">
        <input className={inputClass} value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={12} />
      </Field>
      <AvatarPicker value={avatar} onChange={setAvatar} />
      <StartingBooksField value={starting} onChange={setStarting} />
      <p className="text-xs text-sky-ink/55">
        지금 {kid.countedBooks}권 · ⭐{kid.balance.toLocaleString()}P
      </p>
      {error && <p className="text-sm font-semibold text-berry">{error}</p>}
      <Button type="submit" variant="secondary" className="w-full">
        저장
      </Button>
    </form>
  );
}

function StartingBooksField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { settings } = useApp();
  const n = Number(value || 0);
  const goal = nextGoal(n, settings.rewardStep);
  const hint =
    n > 0
      ? `${n}권부터 시작해요. ${goal.next}권 보상까지 ${goal.remaining}권 남아요.${n >= settings.rewardStep ? " 이미 지난 보상 구간은 포인트 없이 지나가요." : ""}`
      : "앱을 쓰기 전에 읽은 책이 있으면 적어주세요. 읽은 권수에 더해져요.";
  return (
    <Field label="앱 쓰기 전에 읽은 책 (권)" hint={hint}>
      <input className={inputClass} inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 5))} placeholder="0" />
    </Field>
  );
}

function NewChild({ onDone }: { onDone: () => void }) {
  const { toast } = useApp();
  const [nickname, setNickname] = useState("");
  const [avatar, setAvatar] = useState("🐰");
  const [starting, setStarting] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-3 rounded-2xl bg-sky-soft p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        try {
          const id = await addChild({ nickname, avatar });
          if (Number(starting || 0) > 0) await setStartingBooks(id, Number(starting));
          toast(`${nickname.trim()}의 책장을 만들었어요.`);
          onDone();
        } catch (err) {
          setError(err instanceof Error ? err.message : "추가하지 못했어요.");
        }
      }}
    >
      <Field label="새 아이 이름(별명)">
        <input className={inputClass} value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={12} required />
      </Field>
      <AvatarPicker value={avatar} onChange={setAvatar} />
      <StartingBooksField value={starting} onChange={setStarting} />
      {error && <p className="text-sm font-semibold text-berry">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" onClick={onDone}>
          취소
        </Button>
        <Button type="submit">추가</Button>
      </div>
    </form>
  );
}

function ResetSection() {
  const { kids, toast } = useApp();
  const [target, setTarget] = useState<Child | null>(null);
  return (
    <Card title="기록 초기화">
      <p className="mb-3 text-sm text-sky-ink/70">
        한 아이의 책 기록, 읽은 권수, 포인트, 배지, 앱 쓰기 전 권수를 모두 지우고 처음부터 시작해요. 아이 프로필과 다른 아이 기록은 그대로예요.
      </p>
      <div className="grid gap-2">
        {kids.map((k) => (
          <Button key={k.id} variant="danger" onClick={() => setTarget(k)}>
            {k.avatar} {k.nickname} 기록 초기화
          </Button>
        ))}
      </div>
      {target && <ResetSheet kid={target} onClose={() => setTarget(null)} onDone={(msg) => { setTarget(null); toast(msg); }} />}
    </Card>
  );
}

function ResetSheet({ kid, onClose, onDone }: { kid: Child; onClose: () => void; onDone: (message: string) => void }) {
  const [backedUp, setBackedUp] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState<"backup" | "reset" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const phrase = `${kid.nickname} 초기화`;

  async function backup() {
    setError(null);
    setBusy("backup");
    try {
      const result = await saveFile(backupFileName("backup"), JSON.stringify(await loadEverything()), "application/json");
      if (result !== "cancelled") setBackedUp(true);
    } catch {
      setError("백업을 만들지 못했어요. 인터넷 연결을 확인해주세요.");
    } finally {
      setBusy(null);
    }
  }

  async function reset() {
    setError(null);
    setBusy("reset");
    try {
      await resetChild(kid.id);
      onDone(`${kid.nickname}의 기록을 초기화했어요.`);
    } catch {
      setError("초기화하지 못했어요. 인터넷 연결을 확인하고 다시 해주세요.");
      setBusy(null);
    }
  }

  return (
    <Sheet title={`${kid.nickname} 기록 초기화`} onClose={onClose}>
      <ul className="space-y-1 rounded-2xl bg-berry/5 p-4 text-sm">
        <li>📚 책 기록과 표지 사진 — <b>모두 지워져요</b></li>
        <li>📖 읽은 권수 {kid.countedBooks}권 → 0권</li>
        <li>⭐ 포인트 {kid.balance.toLocaleString()}P와 내역 → 0P</li>
        <li>🏅 배지 → 없음 (보상은 다시 처음부터)</li>
      </ul>
      <p className="mt-2 text-xs text-sky-ink/60">되돌릴 수 없어요. 아래 백업 파일이 있으면 ‘백업 파일로 복원’으로 되살릴 수 있어요.</p>

      <div className="mt-4 space-y-3">
        <div>
          <p className="mb-1.5 text-sm font-bold">1. 먼저 백업 저장</p>
          {backedUp ? (
            <p className="rounded-2xl bg-leaf/10 px-4 py-3 text-sm font-semibold text-leaf">✔ 백업을 저장했어요</p>
          ) : (
            <>
              <Button variant="secondary" className="w-full" disabled={!!busy} onClick={backup}>
                💾 {busy === "backup" ? "만드는 중…" : "전체 백업 저장하기"}
              </Button>
              <button type="button" className="mt-1 w-full text-xs text-sky-ink/50" onClick={() => setBackedUp(true)}>
                백업 없이 진행 (되살릴 수 없어요)
              </button>
            </>
          )}
        </div>
        {backedUp && (
          <div>
            <Field label={`2. 확인을 위해 ‘${phrase}’라고 적어주세요`}>
              <input className={inputClass} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={phrase} autoComplete="off" />
            </Field>
            <Button variant="danger" className="mt-3 w-full" disabled={typed.trim() !== phrase || !!busy} onClick={reset}>
              {busy === "reset" ? "초기화하는 중…" : "초기화하기"}
            </Button>
          </div>
        )}
        {error && <p className="text-sm font-semibold text-berry">{error}</p>}
      </div>
    </Sheet>
  );
}

function PinSection() {
  const { toast } = useApp();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <Card title="부모 비밀번호(4자리) 바꾸기">
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          try {
            await changePin(pin);
            setPin("");
            toast("비밀번호를 바꿨어요.");
          } catch (err) {
            setError(err instanceof Error ? err.message : "바꾸지 못했어요.");
          }
        }}
      >
        <input className={inputClass} type="password" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="새 비밀번호 4자리" aria-label="새 비밀번호" autoComplete="new-password" />
        <Button type="submit" variant="secondary" className="shrink-0" disabled={pin.length !== 4}>
          바꾸기
        </Button>
      </form>
      {error && <p className="mt-2 text-sm font-semibold text-berry">{error}</p>}
    </Card>
  );
}

function AccountSection() {
  const { user, familyId, resetFamily, toast } = useApp();
  const members = useMembers();
  const ownerUid = useOwnerUid(familyId);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isOwner = ownerUid === user.uid;

  async function makeInvite() {
    setError(null);
    try {
      setInvite(await createInvite());
    } catch {
      setError("초대 코드를 만들지 못했어요. 인터넷 연결을 확인해주세요.");
    }
  }

  async function share(inv: Invite) {
    const url = `${window.location.origin}/?invite=${inv.code}`;
    const text = `Sky Library 가족 책장 초대 코드: ${inv.code}\n아래 주소를 열고, 내 이메일로 계정을 만든 뒤 코드를 넣어주세요.\n${url}`;
    try {
      if (navigator.share) await navigator.share({ title: "Sky Library 초대", text });
      else {
        await navigator.clipboard.writeText(text);
        toast("초대 내용을 복사했어요.");
      }
    } catch {
      // 공유 창을 닫은 경우
    }
  }

  async function act(fn: () => Promise<void>, done: string) {
    setError(null);
    try {
      await fn();
      toast(done);
    } catch (err) {
      setError(err instanceof Error ? err.message : "처리하지 못했어요.");
    }
  }

  return (
    <Card title="가족 구성원">
      <ul className="mb-4 divide-y divide-sky-main/10">
        {(members ?? []).map((m) => (
          <li key={m.uid} className="py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold">
                  {m.email || "(이메일 없음)"}
                  {m.uid === user.uid && <span className="ml-1 text-xs text-sky-deep">(나)</span>}
                </p>
                <p className="text-xs text-sky-ink/55">
                  {m.uid === ownerUid ? "👑 책장 주인" : `${new Date(m.joinedAt).toLocaleDateString("ko-KR")} 참여`}
                </p>
              </div>
              {isOwner && m.uid !== ownerUid && (
                <div className="flex shrink-0 gap-3 text-sm font-bold">
                  <button
                    className="text-sky-deep"
                    onClick={() => {
                      if (!confirm(`${m.email} 님에게 책장 주인을 넘길까요? 넘기면 구성원 내보내기·주인 넘기기는 그분만 할 수 있어요.`)) return;
                      act(() => transferOwnership(m.uid), "주인을 넘겼어요.");
                    }}
                  >
                    주인 넘기기
                  </button>
                  <button
                    className="text-berry"
                    onClick={() => {
                      if (!confirm(`${m.email} 님을 가족 책장에서 내보낼까요?`)) return;
                      act(() => removeMember(m.uid), "내보냈어요.");
                    }}
                  >
                    내보내기
                  </button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>

      {invite ? (
        <div className="mb-4 space-y-3 rounded-2xl bg-sky-soft p-4 text-center">
          <p className="text-sm text-sky-ink/70">이 코드를 가족에게 알려주세요</p>
          <p className="text-3xl font-extrabold tracking-[0.25em]" aria-label={`초대 코드 ${invite.code.split("").join(" ")}`}>
            {invite.code}
          </p>
          <p className="text-xs text-sky-ink/55">{new Date(invite.expiresAt).toLocaleDateString("ko-KR")}까지 쓸 수 있어요</p>
          <Button className="w-full" onClick={() => share(invite)}>
            📤 초대 보내기 (카톡·문자)
          </Button>
        </div>
      ) : (
        <Button variant="secondary" className="mb-4 w-full" onClick={makeInvite}>
          💌 가족 초대 코드 만들기
        </Button>
      )}
      {error && <p className="mb-3 text-sm font-semibold text-berry">{error}</p>}

      <p className="mb-3 text-xs text-sky-ink/55">
        초대받은 가족은 자기 이메일로 계정을 만든 뒤 코드를 넣으면 같은 책장을 봐요. 아이 폰은 부모 중 한 명의 계정으로 로그인해도 돼요.
      </p>

      {!isOwner && ownerUid && (
        <Button
          variant="danger"
          className="w-full"
          onClick={async () => {
            if (!confirm("이 가족 책장에서 나갈까요? 기록은 그대로 남아요.")) return;
            try {
              await leaveFamily();
              resetFamily();
            } catch (err) {
              setError(err instanceof Error ? err.message : "나가지 못했어요.");
            }
          }}
        >
          이 책장에서 나가기
        </Button>
      )}
    </Card>
  );
}

function MyAccountSection() {
  const { user, toast } = useApp();
  const [open, setOpen] = useState<"password" | "email" | "delete" | null>(null);
  return (
    <Card title="내 계정">
      <p className="mb-4 text-sm">
        <span className="text-sky-ink/60">로그인한 이메일</span>
        <br />
        <b className="break-all">{user.email}</b>
      </p>
      <div className="grid gap-2">
        <Button variant="secondary" onClick={() => setOpen("password")}>🔑 로그인 비밀번호 바꾸기</Button>
        <Button variant="secondary" onClick={() => setOpen("email")}>✉️ 이메일 바꾸기</Button>
        <Button
          variant="secondary"
          onClick={() => {
            if (confirm(`${user.email} — 이 폰에서 로그아웃할까요? 기록은 지워지지 않아요.`)) signOut(getFirebaseAuth());
          }}
        >
          이 폰에서 로그아웃
        </Button>
        <button className="mt-2 text-sm font-semibold text-berry" onClick={() => setOpen("delete")}>
          계정 탈퇴
        </button>
      </div>
      {open === "password" && <PasswordSheet onClose={() => setOpen(null)} onDone={() => { setOpen(null); toast("로그인 비밀번호를 바꿨어요."); }} />}
      {open === "email" && <EmailSheet onClose={() => setOpen(null)} />}
      {open === "delete" && <DeleteAccountSheet onClose={() => setOpen(null)} />}
    </Card>
  );
}

function PasswordSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title="로그인 비밀번호 바꾸기" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (next !== again) return setError("새 비밀번호 두 개가 서로 달라요.");
          setBusy(true);
          try {
            await changePassword(current, next);
            onDone();
          } catch (err) {
            setError(err instanceof Error ? err.message : "바꾸지 못했어요.");
            setBusy(false);
          }
        }}
      >
        <Field label="지금 로그인 비밀번호">
          <input className={inputClass} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        </Field>
        <Field label="새 비밀번호" hint="6자 이상. 다른 폰에서도 다음 로그인부터 새 비밀번호를 써요.">
          <input className={inputClass} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} minLength={6} required />
        </Field>
        <Field label="새 비밀번호 한 번 더">
          <input className={inputClass} type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} minLength={6} required />
        </Field>
        {error && <p className="text-sm font-semibold text-berry">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "바꾸는 중…" : "바꾸기"}</Button>
      </form>
    </Sheet>
  );
}

function EmailSheet({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title="이메일 바꾸기" onClose={onClose}>
      {sent ? (
        <div className="space-y-3">
          <p className="rounded-2xl bg-leaf/10 p-4 font-semibold text-leaf">✔ {sent} 으로 확인 메일을 보냈어요.</p>
          <p className="text-sm text-sky-ink/70">
            메일의 링크를 누르면 그때 이메일이 바뀌어요. 바뀐 뒤에는 이 폰과 다른 폰에서 <b>새 이메일</b>로 다시 로그인해주세요. 메일이 안 보이면 스팸함도 확인해주세요.
          </p>
          <Button className="w-full" onClick={onClose}>확인</Button>
        </div>
      ) : (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            setBusy(true);
            try {
              await changeEmail(current, email);
              setSent(email.trim());
            } catch (err) {
              setError(err instanceof Error ? err.message : "바꾸지 못했어요.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field label="새 이메일">
            <input className={inputClass} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Field label="지금 비밀번호" hint="본인 확인을 위해 필요해요.">
            <input className={inputClass} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
          </Field>
          {error && <p className="text-sm font-semibold text-berry">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "보내는 중…" : "확인 메일 보내기"}</Button>
        </form>
      )}
    </Sheet>
  );
}

function DeleteAccountSheet({ onClose }: { onClose: () => void }) {
  const [plan, setPlan] = useState<DeletePlan | null>(null);
  const [password, setPassword] = useState("");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    planAccountDeletion().then(
      (p) => alive && setPlan(p),
      () => alive && setError("정보를 불러오지 못했어요. 인터넷 연결을 확인해주세요."),
    );
    return () => {
      alive = false;
    };
  }, []);

  return (
    <Sheet title="계정 탈퇴" onClose={onClose}>
      {!plan && !error && <p className="py-6 text-center text-sky-ink/60">확인하는 중…</p>}
      {plan?.kind === "owner-with-family" && (
        <div className="space-y-3">
          <p className="rounded-2xl bg-sun-soft p-4 font-semibold">
            책장 주인이라 바로 탈퇴할 수 없어요. 다른 가족 {plan.others}명이 이 책장을 쓰고 있어요.
          </p>
          <p className="text-sm text-sky-ink/70">‘가족 구성원’에서 다른 가족에게 <b>주인 넘기기</b>를 한 뒤 탈퇴해주세요. 그러면 책장과 기록은 남은 가족이 계속 써요.</p>
          <Button className="w-full" onClick={onClose}>확인</Button>
        </div>
      )}
      {plan && plan.kind !== "owner-with-family" && (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            setBusy(true);
            try {
              await deleteAccount(password);
            } catch (err) {
              setError(err instanceof Error ? err.message : "탈퇴하지 못했어요.");
              setBusy(false);
            }
          }}
        >
          <ul className="space-y-1 rounded-2xl bg-berry/5 p-4 text-sm">
            <li>👤 내 계정이 지워지고, 이 이메일로는 다시 로그인할 수 없어요.</li>
            {plan.kind === "member" ? (
              <li>📚 가족 책장과 기록은 <b>그대로 남아요</b>. 나만 빠져요.</li>
            ) : (
              <li>📚 혼자 쓰는 책장이라 <b>모든 아이의 책 기록·포인트가 함께 지워져요</b>. 먼저 ‘기록 내보내기’로 백업해두세요.</li>
            )}
            <li>되돌릴 수 없어요.</li>
          </ul>
          <Field label="지금 비밀번호">
            <input className={inputClass} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </Field>
          <Field label="확인을 위해 ‘탈퇴’라고 적어주세요">
            <input className={inputClass} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </Field>
          <Button type="submit" variant="danger" className="w-full" disabled={busy || typed.trim() !== "탈퇴" || !password}>
            {busy ? "탈퇴하는 중…" : "계정 탈퇴"}
          </Button>
        </form>
      )}
      {error && <p className="mt-3 text-sm font-semibold text-berry">{error}</p>}
    </Sheet>
  );
}
