import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, asc, eq, gte, lt, or, sql } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import {
  db,
  autoSchool55CadetsTable,
  autoSchool55DrivingSlotsTable,
  autoSchool55FuelLogsTable,
  autoSchool55InstallmentsTable,
  autoSchool55InstructorsTable,
  autoSchool55LoginAttemptsTable,
} from "@workspace/db";
import {
  BookAutoSchool55DrivingSlotBody,
  BookAutoSchool55DrivingSlotResponse,
  BookAutoSchool55StudentDrivingSlotBody,
  BookAutoSchool55StudentDrivingSlotResponse,
  CancelAutoSchool55StudentDrivingSlotParams,
  CancelAutoSchool55StudentDrivingSlotResponse,
  CheckAutoSchool55InstallmentsCronHeader,
  CheckAutoSchool55InstallmentsCronResponse,
  CompleteAutoSchool55DrivingLessonBody,
  CompleteAutoSchool55DrivingLessonResponse,
  CreateAutoSchool55CadetBody,
  CreateAutoSchool55CadetResponse,
  CreateAutoSchool55DrivingSlotBody,
  CreateAutoSchool55DrivingSlotResponse,
  CreateAutoSchool55FuelLogBody,
  CreateAutoSchool55FuelLogResponse,
  CreateAutoSchool55InstallmentBody,
  CreateAutoSchool55InstallmentResponse,
  CreateAutoSchool55InstructorBody,
  CreateAutoSchool55InstructorResponse,
  DecideAutoSchool55InstallmentBody,
  DecideAutoSchool55InstallmentParams,
  DecideAutoSchool55InstallmentResponse,
  GetAutoSchool55ConfigResponse,
  GetAutoSchool55DashboardResponse,
  GetAutoSchool55DrivingRecordParams,
  GetAutoSchool55DrivingRecordResponse,
  GetAutoSchool55PayrollQueryParams,
  GetAutoSchool55PayrollResponse,
  GetAutoSchool55SessionResponse,
  GetAutoSchool55StudentDashboardResponse,
  GetAutoSchool55StudentQrResponse,
  GetAutoSchool55StudentSessionResponse,
  HandleAutoSchool55TelegramWebhookBody,
  HandleAutoSchool55TelegramWebhookHeader,
  HandleAutoSchool55TelegramWebhookResponse,
  ListAutoSchool55CadetsQueryParams,
  ListAutoSchool55CadetsResponse,
  ListAutoSchool55DrivingSlotsQueryParams,
  ListAutoSchool55DrivingSlotsResponse,
  ListAutoSchool55ExamReadinessResponse,
  ListAutoSchool55FuelLogsResponse,
  ListAutoSchool55InstallmentsResponse,
  ListAutoSchool55InstructorsResponse,
  LoginAutoSchool55CadetTelegramBody,
  LoginAutoSchool55CadetTelegramResponse,
  LoginAutoSchool55StaffBody,
  LoginAutoSchool55StaffResponse,
  ReportAutoSchool55StudentPaymentParams,
  ReportAutoSchool55StudentPaymentResponse,
  UpdateAutoSchool55CadetBody,
  UpdateAutoSchool55CadetParams,
  UpdateAutoSchool55CadetResponse,
} from "@workspace/api-zod";
import {
  cadetIdFromRequest,
  cadetSessionFromRequest,
  clearCadetCookie,
  clearStaffCookie,
  createCadetConfirmationCode,
  createCadetCookie,
  createStaffCookie,
  staffSessionFromRequest,
  verifyCadetConfirmationCode,
  verifyStaffPassword,
  verifyTelegramInitData,
} from "../lib/auto-school-55-auth";
import {
  cadetIsExamReady,
  dashboardMetrics,
  loadCadets,
  loadDrivingRecord,
  loadDrivingSlots,
  loadExamReadiness,
  loadFuelLogs,
  loadInstructors,
  loadInstallments,
  loadPayroll,
  loadStudentDashboard,
  pendingInstallmentsDueSoon,
  pendingLessonsForReminder,
  publicCadet,
  refreshCadetDebtBlocks,
  markInstallmentReminderSent,
  markLessonReminderSent,
  omskDateOffset,
  omskToday,
} from "../lib/auto-school-55-service";

const router: IRouter = Router();
const apiPrefix = "/auto-school-55";
const telegramToken = () => process.env.TELEGRAM_BOT_TOKEN;
const telegramAdminChat = () => process.env.TELEGRAM_ADMIN_CHAT_ID;
const telegramSecret = () =>
  process.env.TELEGRAM_WEBHOOK_SECRET ?? process.env.WEBHOOK_SECRET;

function dateOnly(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  return value instanceof Date ? value.toISOString().slice(0, 10) : value;
}

function fail(res: Response, status: number, error: string): void {
  res.status(status).json({ error });
}

function requestError(req: Request, message: string, error: unknown): void {
  req.log.error({ err: error }, message);
}

function sameSecret(left: string, right: string): boolean {
  const a = createHash("sha256").update(left).digest();
  const b = createHash("sha256").update(right).digest();
  return timingSafeEqual(a, b);
}

async function callTelegram(method: string, payload: Record<string, unknown>): Promise<boolean> {
  const token = telegramToken();
  if (!token) return false;
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return false;
    const result = (await response.json()) as { ok?: boolean };
    return result.ok === true;
  } catch {
    return false;
  }
}

async function notifyAdmin(text: string, callbackData?: string): Promise<boolean> {
  const chatId = telegramAdminChat();
  if (!chatId) return false;
  const replyMarkup = callbackData
    ? {
        inline_keyboard: [[{
          text: callbackData.startsWith("pay_ok:")
            ? "Подтвердить оплату взноса"
            : "Допустить к экзамену в ГИБДД",
          callback_data: callbackData,
        }]],
      }
    : undefined;
  return callTelegram("sendMessage", {
    chat_id: chatId,
    text,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  });
}

async function requireCronSecret(req: Request, res: Response): Promise<boolean> {
  const configured = process.env.CRON_SECRET;
  if (!configured || configured.length < 16) {
    fail(res, 503, "CRON_SECRET длиной не менее 16 символов не настроен.");
    return false;
  }
  const parsed = CheckAutoSchool55InstallmentsCronHeader.safeParse(req.headers);
  if (!parsed.success || !sameSecret(parsed.data["x-cron-secret"], configured)) {
    fail(res, 401, "Недействительный секрет планировщика.");
    return false;
  }
  return true;
}

async function loginRateStatus(ipHash: string): Promise<"allowed" | "locked"> {
  const [row] = await db
    .select()
    .from(autoSchool55LoginAttemptsTable)
    .where(eq(autoSchool55LoginAttemptsTable.ipHash, ipHash))
    .limit(1);
  return row?.lockedUntil && row.lockedUntil > new Date() ? "locked" : "allowed";
}

async function recordBadLogin(ipHash: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(autoSchool55LoginAttemptsTable)
      .where(eq(autoSchool55LoginAttemptsTable.ipHash, ipHash))
      .for("update")
      .limit(1);
    const now = new Date();
    const windowExpired = !row || now.getTime() - row.windowStartedAt.getTime() > 15 * 60 * 1000;
    const attempts = windowExpired ? 1 : row.attempts + 1;
    await tx
      .insert(autoSchool55LoginAttemptsTable)
      .values({
        ipHash,
        windowStartedAt: windowExpired ? now : row.windowStartedAt,
        attempts,
        lockedUntil: attempts >= 5 ? new Date(now.getTime() + 15 * 60 * 1000) : null,
      })
      .onConflictDoUpdate({
        target: autoSchool55LoginAttemptsTable.ipHash,
        set: {
          windowStartedAt: windowExpired ? now : row!.windowStartedAt,
          attempts,
          lockedUntil: attempts >= 5 ? new Date(now.getTime() + 15 * 60 * 1000) : null,
        },
      });
  });
}

async function clearBadLogins(ipHash: string): Promise<void> {
  await db
    .delete(autoSchool55LoginAttemptsTable)
    .where(eq(autoSchool55LoginAttemptsTable.ipHash, ipHash));
}

async function getSlotResponse(slotId: string) {
  const [slot] = await db
    .select({
      id: autoSchool55DrivingSlotsTable.id,
      instructorId: autoSchool55DrivingSlotsTable.instructorId,
      cadetId: autoSchool55DrivingSlotsTable.cadetId,
      slotStart: autoSchool55DrivingSlotsTable.slotStart,
      academicHours: autoSchool55DrivingSlotsTable.academicHours,
      meetingPoint: autoSchool55DrivingSlotsTable.meetingPoint,
      lessonTopic: autoSchool55DrivingSlotsTable.lessonTopic,
      status: autoSchool55DrivingSlotsTable.status,
      completedAt: autoSchool55DrivingSlotsTable.completedAt,
      cadetName: autoSchool55CadetsTable.fullName,
      instructorName: autoSchool55InstructorsTable.fullName,
      carModel: autoSchool55InstructorsTable.carModel,
      carPlate: autoSchool55InstructorsTable.carPlate,
    })
    .from(autoSchool55DrivingSlotsTable)
    .innerJoin(
      autoSchool55InstructorsTable,
      eq(autoSchool55DrivingSlotsTable.instructorId, autoSchool55InstructorsTable.id),
    )
    .leftJoin(
      autoSchool55CadetsTable,
      eq(autoSchool55DrivingSlotsTable.cadetId, autoSchool55CadetsTable.id),
    )
    .where(eq(autoSchool55DrivingSlotsTable.id, slotId))
    .limit(1);
  return slot ?? null;
}

async function reserveSlot(cadetId: string, slotId: string): Promise<"ok" | "not-found" | "blocked" | "unavailable"> {
  return db.transaction(async (tx) => {
    const [cadet] = await tx
      .select()
      .from(autoSchool55CadetsTable)
      .where(eq(autoSchool55CadetsTable.id, cadetId))
      .for("update")
      .limit(1);
    if (!cadet) return "not-found";
    if (cadet.isBlockedByDebt) return "blocked";

    const [slot] = await tx
      .select()
      .from(autoSchool55DrivingSlotsTable)
      .where(eq(autoSchool55DrivingSlotsTable.id, slotId))
      .for("update")
      .limit(1);
    if (!slot) return "not-found";
    if (slot.status !== "available" || slot.slotStart <= new Date()) return "unavailable";

    await tx
      .update(autoSchool55DrivingSlotsTable)
      .set({ cadetId, status: "booked", reminderSentAt: null })
      .where(
        and(
          eq(autoSchool55DrivingSlotsTable.id, slotId),
          eq(autoSchool55DrivingSlotsTable.status, "available"),
        ),
      );
    return "ok";
  });
}

async function releaseStudentSlot(
  cadetId: string,
  slotId: string,
): Promise<"ok" | "not-found" | "unavailable" | "too-late"> {
  return db.transaction(async (tx) => {
    const [slot] = await tx
      .select()
      .from(autoSchool55DrivingSlotsTable)
      .where(eq(autoSchool55DrivingSlotsTable.id, slotId))
      .for("update")
      .limit(1);
    if (!slot) return "not-found";
    if (slot.status !== "booked" || slot.cadetId !== cadetId) return "unavailable";
    if (slot.slotStart.getTime() - Date.now() < 12 * 60 * 60 * 1000) return "too-late";

    await tx
      .update(autoSchool55DrivingSlotsTable)
      .set({ status: "available", cadetId: null, reminderSentAt: null })
      .where(
        and(
          eq(autoSchool55DrivingSlotsTable.id, slotId),
          eq(autoSchool55DrivingSlotsTable.status, "booked"),
          eq(autoSchool55DrivingSlotsTable.cadetId, cadetId),
        ),
      );
    return "ok";
  });
}

async function decideInstallment(
  installmentId: string,
  decision: "confirmed" | "rejected",
  paidAt?: Date | null,
): Promise<{ installment: Awaited<ReturnType<typeof loadInstallments>>[number] | null; cadetId: string | null; newlyConfirmed: boolean }> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(autoSchool55InstallmentsTable)
      .where(eq(autoSchool55InstallmentsTable.id, installmentId))
      .for("update")
      .limit(1);
    if (!row) return { installment: null, cadetId: null, newlyConfirmed: false };

    const [cadet] = await tx
      .select()
      .from(autoSchool55CadetsTable)
      .where(eq(autoSchool55CadetsTable.id, row.cadetId))
      .for("update")
      .limit(1);
    if (!cadet) return { installment: null, cadetId: null, newlyConfirmed: false };

    if (row.status === "confirmed") {
      return {
        installment: {
          id: row.id,
          cadetId: row.cadetId,
          cadetName: cadet.fullName,
          amountRub: row.amountRub,
          dueDate: row.dueDate,
          paidAt: row.paidAt,
          purpose: row.purpose,
          status: row.status,
          createdAt: row.createdAt,
        },
        cadetId: cadet.id,
        newlyConfirmed: false,
      };
    }

    if (row.status === "rejected" && decision === "confirmed") {
      return { installment: null, cadetId: null, newlyConfirmed: false };
    }

    const nextStatus = decision;
    const nextPaidAt = decision === "confirmed" ? paidAt ?? new Date() : null;
    await tx
      .update(autoSchool55InstallmentsTable)
      .set({ status: nextStatus, paidAt: nextPaidAt })
      .where(eq(autoSchool55InstallmentsTable.id, installmentId));

    if (decision === "confirmed") {
      await tx
        .update(autoSchool55CadetsTable)
        .set({
          paidAmount: cadet.paidAmount + row.amountRub,
          isBlockedByDebt: false,
        })
        .where(eq(autoSchool55CadetsTable.id, cadet.id));
    }

    const pendingDebt = await tx
      .select({ id: autoSchool55InstallmentsTable.id })
      .from(autoSchool55InstallmentsTable)
      .where(
        and(
          eq(autoSchool55InstallmentsTable.cadetId, cadet.id),
          or(
            eq(autoSchool55InstallmentsTable.status, "pending"),
            eq(autoSchool55InstallmentsTable.status, "reported"),
            eq(autoSchool55InstallmentsTable.status, "overdue"),
            eq(autoSchool55InstallmentsTable.status, "rejected"),
            eq(autoSchool55InstallmentsTable.status, "rejected"),
          ),
          sql`${autoSchool55InstallmentsTable.dueDate} <= ${omskDateOffset(-5)}`,
        ),
      )
      .limit(1);
    const [nextInstallment] = await tx
      .select({ dueDate: autoSchool55InstallmentsTable.dueDate })
      .from(autoSchool55InstallmentsTable)
      .where(
        and(
          eq(autoSchool55InstallmentsTable.cadetId, cadet.id),
          or(
            eq(autoSchool55InstallmentsTable.status, "pending"),
            eq(autoSchool55InstallmentsTable.status, "reported"),
            eq(autoSchool55InstallmentsTable.status, "overdue"),
          ),
          gte(autoSchool55InstallmentsTable.dueDate, omskToday()),
        ),
      )
      .orderBy(asc(autoSchool55InstallmentsTable.dueDate))
      .limit(1);
    await tx
      .update(autoSchool55CadetsTable)
      .set({
        isBlockedByDebt: pendingDebt.length > 0,
        nextPaymentDue: nextInstallment?.dueDate ?? null,
      })
      .where(eq(autoSchool55CadetsTable.id, cadet.id));

    const [updated] = await tx
      .select()
      .from(autoSchool55InstallmentsTable)
      .where(eq(autoSchool55InstallmentsTable.id, installmentId))
      .limit(1);
    return {
      installment: {
        id: updated.id,
        cadetId: updated.cadetId,
        cadetName: cadet.fullName,
        amountRub: updated.amountRub,
        dueDate: updated.dueDate,
        paidAt: updated.paidAt,
        purpose: updated.purpose,
        status: updated.status,
        createdAt: updated.createdAt,
      },
      cadetId: cadet.id,
      newlyConfirmed: decision === "confirmed",
    };
  });
}

router.get(`${apiPrefix}/config`, (_req, res): void => {
  res.json(
    GetAutoSchool55ConfigResponse.parse({
      databaseEnabled: Boolean(process.env.DATABASE_URL),
      staffPasswordConfigured: Boolean(
        process.env.ADMIN_PASSWORD &&
          process.env.SESSION_SECRET &&
          process.env.SESSION_SECRET.length >= 32,
      ),
      telegramAvailable: Boolean(
        process.env.TELEGRAM_BOT_TOKEN &&
          process.env.TELEGRAM_ADMIN_CHAT_ID &&
          (process.env.TELEGRAM_WEBHOOK_SECRET || process.env.WEBHOOK_SECRET),
      ),
    }),
  );
});

router.get(`${apiPrefix}/auth/session`, (req, res): void => {
  const session = staffSessionFromRequest(req);
  res.json(
    GetAutoSchool55SessionResponse.parse({
      authenticated: Boolean(session),
      expiresAt: session?.expiresAt ?? null,
    }),
  );
});

router.post(`${apiPrefix}/auth/login`, async (req, res): Promise<void> => {
  const parsed = LoginAutoSchool55StaffBody.safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, "Проверьте пароль.");
    return;
  }
  if (!process.env.ADMIN_PASSWORD || !process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
    fail(res, 503, "Настройте ADMIN_PASSWORD и SESSION_SECRET для рабочих ролей.");
    return;
  }
  const ipHash = createHash("sha256")
    .update(`auto-school-55:${req.ip ?? "unknown"}`)
    .digest("hex");
  try {
    if ((await loginRateStatus(ipHash)) === "locked") {
      fail(res, 429, "Слишком много попыток. Подождите 15 минут.");
      return;
    }
    if (!verifyStaffPassword(parsed.data.password)) {
      await recordBadLogin(ipHash);
      fail(res, 401, "Пароль не подошёл.");
      return;
    }
    await clearBadLogins(ipHash);
    const session = createStaffCookie();
    res.setHeader("Set-Cookie", session.header);
    res.json(
      LoginAutoSchool55StaffResponse.parse({
        authenticated: true,
        expiresAt: session.expiresAt,
      }),
    );
  } catch (error) {
    requestError(req, "AutoSchool 55 staff login failed", error);
    fail(res, 500, "Не удалось начать рабочую сессию.");
  }
});

router.post(`${apiPrefix}/auth/logout`, (req, res): void => {
  if (staffSessionFromRequest(req)) res.setHeader("Set-Cookie", clearStaffCookie());
  res.status(204).end();
});

router.post(`${apiPrefix}/student/auth/telegram`, async (req, res): Promise<void> => {
  const parsed = LoginAutoSchool55CadetTelegramBody.safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, "Не удалось проверить вход Telegram.");
    return;
  }
  const token = telegramToken();
  if (!token || !process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
    fail(res, 503, "Вход через Telegram не настроен.");
    return;
  }
  const identity = verifyTelegramInitData(parsed.data.initData, token);
  if (!identity) {
    fail(res, 401, "Данные Telegram недействительны или устарели.");
    return;
  }
  try {
    const [cadet] = await db
      .select()
      .from(autoSchool55CadetsTable)
      .where(eq(autoSchool55CadetsTable.telegramChatId, identity.chatId))
      .limit(1);
    if (!cadet) {
      fail(res, 401, "Учётная запись не привязана к Telegram этого курсанта.");
      return;
    }
    const session = createCadetCookie(cadet.id);
    res.setHeader("Set-Cookie", session.header);
    res.json(
      LoginAutoSchool55CadetTelegramResponse.parse({
        authenticated: true,
        cadetId: cadet.id,
        displayName: cadet.fullName,
        expiresAt: session.expiresAt,
      }),
    );
  } catch (error) {
    requestError(req, "AutoSchool 55 Telegram login failed", error);
    fail(res, 500, "Не удалось войти в кабинет курсанта.");
  }
});

router.get(`${apiPrefix}/student/session`, async (req, res): Promise<void> => {
  const session = cadetSessionFromRequest(req);
  if (!session) {
    res.json(
      GetAutoSchool55StudentSessionResponse.parse({
        authenticated: false,
        cadetId: null,
        displayName: null,
        expiresAt: null,
      }),
    );
    return;
  }
  try {
    const [cadet] = await db
      .select({ id: autoSchool55CadetsTable.id, fullName: autoSchool55CadetsTable.fullName })
      .from(autoSchool55CadetsTable)
      .where(eq(autoSchool55CadetsTable.id, session.cadetId))
      .limit(1);
    res.json(
      GetAutoSchool55StudentSessionResponse.parse({
        authenticated: Boolean(cadet),
        cadetId: cadet?.id ?? null,
        displayName: cadet?.fullName ?? null,
        expiresAt: cadet ? session.expiresAt : null,
      }),
    );
  } catch (error) {
    requestError(req, "Failed to read AutoSchool 55 student session", error);
    fail(res, 500, "Не удалось проверить вход.");
  }
});

router.post(`${apiPrefix}/student/auth/logout`, (req, res): void => {
  if (cadetIdFromRequest(req)) res.setHeader("Set-Cookie", clearCadetCookie());
  res.status(204).end();
});

router.get(`${apiPrefix}/student/dashboard`, async (req, res): Promise<void> => {
  const cadetId = cadetIdFromRequest(req);
  if (!cadetId) {
    fail(res, 401, "Сначала войдите в кабинет курсанта.");
    return;
  }
  try {
    const dashboard = await loadStudentDashboard(cadetId);
    if (!dashboard) {
      res.setHeader("Set-Cookie", clearCadetCookie());
      fail(res, 401, "Карточка курсанта больше недоступна.");
      return;
    }
    res.json(GetAutoSchool55StudentDashboardResponse.parse(dashboard));
  } catch (error) {
    requestError(req, "Failed to load AutoSchool 55 student dashboard", error);
    fail(res, 500, "Не удалось загрузить кабинет курсанта.");
  }
});

router.post(`${apiPrefix}/student/driving/book`, async (req, res): Promise<void> => {
  const cadetId = cadetIdFromRequest(req);
  if (!cadetId) {
    fail(res, 401, "Сначала войдите в кабинет курсанта.");
    return;
  }
  const parsed = BookAutoSchool55StudentDrivingSlotBody.safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, "Проверьте выбранное время.");
    return;
  }
  try {
    const result = await reserveSlot(cadetId, parsed.data.slotId);
    if (result === "not-found") {
      fail(res, 404, "Слот или курсант не найдены.");
      return;
    }
    if (result === "blocked") {
      fail(res, 409, "Запись приостановлена из-за просроченного платежа.");
      return;
    }
    if (result === "unavailable") {
      fail(res, 409, "Это время уже занято или прошло.");
      return;
    }
    const slot = await getSlotResponse(parsed.data.slotId);
    if (!slot) {
      fail(res, 404, "Слот не найден.");
      return;
    }
    res.json(BookAutoSchool55StudentDrivingSlotResponse.parse(slot));
  } catch (error) {
    requestError(req, "Failed to book AutoSchool 55 student driving slot", error);
    fail(res, 500, "Не удалось записать на вождение.");
  }
});

router.post(`${apiPrefix}/student/driving/:slotId/cancel`, async (req, res): Promise<void> => {
  const cadetId = cadetIdFromRequest(req);
  if (!cadetId) {
    fail(res, 401, "Сначала войдите в кабинет курсанта.");
    return;
  }
  const params = CancelAutoSchool55StudentDrivingSlotParams.safeParse(req.params);
  if (!params.success) {
    fail(res, 400, "Некорректное занятие.");
    return;
  }
  try {
    const result = await releaseStudentSlot(cadetId, params.data.slotId);
    if (result === "not-found") {
      fail(res, 404, "Занятие не найдено.");
      return;
    }
    if (result === "too-late") {
      fail(res, 409, "Занятие можно отменить только не позднее чем за 12 часов.");
      return;
    }
    if (result === "unavailable") {
      fail(res, 409, "Это занятие не принадлежит вашему кабинету или уже изменено.");
      return;
    }
    const slot = await getSlotResponse(params.data.slotId);
    if (!slot) {
      fail(res, 404, "Занятие не найдено.");
      return;
    }
    res.json(CancelAutoSchool55StudentDrivingSlotResponse.parse(slot));
  } catch (error) {
    requestError(req, "Failed to cancel AutoSchool 55 student driving slot", error);
    fail(res, 500, "Не удалось отменить занятие.");
  }
});

router.post(`${apiPrefix}/student/installments/:installmentId/report`, async (req, res): Promise<void> => {
  const cadetId = cadetIdFromRequest(req);
  if (!cadetId) {
    fail(res, 401, "Сначала войдите в кабинет курсанта.");
    return;
  }
  const params = ReportAutoSchool55StudentPaymentParams.safeParse(req.params);
  if (!params.success) {
    fail(res, 400, "Некорректный взнос.");
    return;
  }
  try {
    const [installment] = await db
      .select()
      .from(autoSchool55InstallmentsTable)
      .where(
        and(
          eq(autoSchool55InstallmentsTable.id, params.data.installmentId),
          eq(autoSchool55InstallmentsTable.cadetId, cadetId),
        ),
      )
      .limit(1);
    if (!installment) {
      fail(res, 404, "Взнос не найден.");
      return;
    }
    if (installment.status !== "pending" && installment.status !== "overdue") {
      fail(res, 409, "Этот взнос уже передан на проверку или обработан.");
      return;
    }
    const [updated] = await db
      .update(autoSchool55InstallmentsTable)
      .set({ status: "reported" })
      .where(
        and(
          eq(autoSchool55InstallmentsTable.id, installment.id),
          or(
            eq(autoSchool55InstallmentsTable.status, "pending"),
            eq(autoSchool55InstallmentsTable.status, "overdue"),
          ),
        ),
      )
      .returning();
    if (!updated) {
      fail(res, 409, "Статус взноса уже изменён.");
      return;
    }
    const [cadet] = await db
      .select({ fullName: autoSchool55CadetsTable.fullName })
      .from(autoSchool55CadetsTable)
      .where(eq(autoSchool55CadetsTable.id, cadetId))
      .limit(1);
    await notifyAdmin(
      `Курсант ${cadet?.fullName ?? "—"} сообщил об оплате взноса ${updated.amountRub.toLocaleString("ru-RU")} ₽ (${updated.purpose}). Подтвердите поступление.`,
      `pay_ok:${updated.id}`,
    );
    const response = await loadInstallments().then((rows) => rows.find((row) => row.id === updated.id));
    if (!response) {
      fail(res, 500, "Не удалось проверить статус взноса.");
      return;
    }
    res.json(ReportAutoSchool55StudentPaymentResponse.parse(response));
  } catch (error) {
    requestError(req, "Failed to report AutoSchool 55 installment payment", error);
    fail(res, 500, "Не удалось отправить отметку об оплате.");
  }
});

router.get(`${apiPrefix}/student/qr`, async (req, res): Promise<void> => {
  const cadetId = cadetIdFromRequest(req);
  if (!cadetId) {
    fail(res, 401, "Сначала войдите в кабинет курсанта.");
    return;
  }
  try {
    const [cadet] = await db
      .select()
      .from(autoSchool55CadetsTable)
      .where(eq(autoSchool55CadetsTable.id, cadetId))
      .limit(1);
    if (!cadet) {
      fail(res, 404, "Карточка курсанта не найдена.");
      return;
    }
    const [slot] = await db
      .select({ id: autoSchool55DrivingSlotsTable.id })
      .from(autoSchool55DrivingSlotsTable)
      .where(
        and(
          eq(autoSchool55DrivingSlotsTable.cadetId, cadetId),
          eq(autoSchool55DrivingSlotsTable.status, "booked"),
        ),
      )
      .orderBy(asc(autoSchool55DrivingSlotsTable.slotStart))
      .limit(1);
    if (!slot) {
      fail(res, 409, "Нет занятия, которое можно подтвердить.");
      return;
    }
    const result = createCadetConfirmationCode(cadet.id, slot.id, cadet.qrSecret);
    res.json(GetAutoSchool55StudentQrResponse.parse(result));
  } catch (error) {
    requestError(req, "Failed to create AutoSchool 55 student QR", error);
    fail(res, 500, "Не удалось создать QR-подтверждение.");
  }
});

router.post(`${apiPrefix}/cron/check-installments`, async (req, res): Promise<void> => {
  if (!(await requireCronSecret(req, res))) return;
  try {
    const result = await refreshCadetDebtBlocks();
    res.json(CheckAutoSchool55InstallmentsCronResponse.parse({ ...result, remindersSent: 0 }));
  } catch (error) {
    requestError(req, "AutoSchool 55 installment cron failed", error);
    fail(res, 500, "Не удалось проверить просрочки.");
  }
});

router.post(`${apiPrefix}/cron/reminders`, async (req, res): Promise<void> => {
  if (!(await requireCronSecret(req, res))) return;
  if (!telegramToken()) {
    res.json(CheckAutoSchool55InstallmentsCronResponse.parse({
      checkedInstallments: 0,
      blockedCadets: 0,
      remindersSent: 0,
    }));
    return;
  }
  let remindersSent = 0;
  try {
    const dueInstallments = await pendingInstallmentsDueSoon();
    for (const installment of dueInstallments) {
      if (!installment.chatId || installment.reminderSentAt) continue;
      const sent = await callTelegram("sendMessage", {
        chat_id: installment.chatId,
        text: `Напоминание: через 3 дня наступает срок взноса ${installment.amountRub.toLocaleString("ru-RU")} ₽ «${installment.purpose}» (${installment.dueDate}).`,
      });
      if (sent) {
        await markInstallmentReminderSent(installment.installmentId);
        remindersSent += 1;
      }
    }
    const lessons = await pendingLessonsForReminder();
    for (const lesson of lessons) {
      if (!lesson.chatId || lesson.reminderSentAt) continue;
      const sent = await callTelegram("sendMessage", {
        chat_id: lesson.chatId,
        text: `Напоминание: завтра в ${new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Omsk", hour: "2-digit", minute: "2-digit" }).format(lesson.slotStart)} у вас занятие по вождению. Место встречи: ${lesson.meetingPoint}.`,
      });
      if (sent) {
        await markLessonReminderSent(lesson.slotId);
        remindersSent += 1;
      }
    }
    res.json(CheckAutoSchool55InstallmentsCronResponse.parse({
      checkedInstallments: dueInstallments.length,
      blockedCadets: 0,
      remindersSent,
    }));
  } catch (error) {
    requestError(req, "AutoSchool 55 reminder cron failed", error);
    fail(res, 500, "Не удалось отправить напоминания.");
  }
});

router.post(`${apiPrefix}/telegram/webhook`, async (req, res): Promise<void> => {
  const configuredSecret = telegramSecret();
  if (!telegramToken() || !configuredSecret) {
    res.json(HandleAutoSchool55TelegramWebhookResponse.parse({ ok: true, skipped: true }));
    return;
  }
  const headers = HandleAutoSchool55TelegramWebhookHeader.safeParse(req.headers);
  if (!headers.success || !sameSecret(headers.data["x-telegram-bot-api-secret-token"] ?? "", configuredSecret)) {
    fail(res, 401, "Недействительный секрет Telegram webhook.");
    return;
  }
  const body = HandleAutoSchool55TelegramWebhookBody.safeParse(req.body);
  if (!body.success) {
    fail(res, 400, "Некорректное обновление Telegram.");
    return;
  }
  try {
    const update = body.data as {
      callback_query?: { id?: string; data?: string; message?: { chat?: { id?: number | string } } };
    };
    const callback = update.callback_query;
    if (callback?.id && callback.data) {
      if (callback.data.startsWith("pay_ok:")) {
        const installmentId = callback.data.slice("pay_ok:".length);
        const result = await decideInstallment(installmentId, "confirmed");
        if (result.installment && result.cadetId) {
          await callTelegram("answerCallbackQuery", {
            callback_query_id: callback.id,
            text: "Оплата подтверждена, доступ к записи пересчитан.",
          });
          const [cadet] = await db
            .select()
            .from(autoSchool55CadetsTable)
            .where(eq(autoSchool55CadetsTable.id, result.cadetId))
            .limit(1);
          if (cadet && cadetIsExamReady(cadet)) {
            await notifyAdmin(
              `${cadet.fullName} выполнил все условия допуска к экзамену. Проверьте комплект документов.`,
              `exam_ready:${cadet.id}`,
            );
          }
        } else {
          await callTelegram("answerCallbackQuery", {
            callback_query_id: callback.id,
            text: "Взнос не найден или не может быть подтверждён.",
            show_alert: true,
          });
        }
      } else if (callback.data.startsWith("exam_ready:")) {
        const cadetId = callback.data.slice("exam_ready:".length);
        const [cadet] = await db
          .select()
          .from(autoSchool55CadetsTable)
          .where(eq(autoSchool55CadetsTable.id, cadetId))
          .limit(1);
        if (cadet && cadetIsExamReady(cadet)) {
          await db
            .update(autoSchool55CadetsTable)
            .set({ examSubmittedAt: new Date() })
            .where(eq(autoSchool55CadetsTable.id, cadet.id));
          await callTelegram("answerCallbackQuery", {
            callback_query_id: callback.id,
            text: "Курсант отмечен для подачи на экзамен.",
          });
          if (cadet.telegramChatId) {
            await callTelegram("sendMessage", {
              chat_id: cadet.telegramChatId,
              text: "Автошкола отметила вашу карточку как готовую для подачи на экзамен в ГИБДД. Методист свяжется с вами по дате и документам.",
            });
          }
        } else {
          await callTelegram("answerCallbackQuery", {
            callback_query_id: callback.id,
            text: "Не все четыре условия допуска выполнены.",
            show_alert: true,
          });
        }
      }
    }
    res.json(HandleAutoSchool55TelegramWebhookResponse.parse({ ok: true, skipped: false }));
  } catch (error) {
    requestError(req, "AutoSchool 55 Telegram webhook failed", error);
    fail(res, 500, "Не удалось обработать сообщение Telegram.");
  }
});

router.use((req, res, next) => {
  if (!staffSessionFromRequest(req)) {
    fail(res, 401, "Войдите под паролем сотрудника для доступа к рабочим данным.");
    return;
  }
  next();
});

router.get(`${apiPrefix}/dashboard`, async (req, res): Promise<void> => {
  try {
    res.json(GetAutoSchool55DashboardResponse.parse(await dashboardMetrics()));
  } catch (error) {
    requestError(req, "Failed to load AutoSchool 55 dashboard", error);
    fail(res, 500, "Не удалось загрузить сводку.");
  }
});

router.get(`${apiPrefix}/cadets`, async (req, res): Promise<void> => {
  const query = ListAutoSchool55CadetsQueryParams.safeParse(req.query);
  if (!query.success) {
    fail(res, 400, "Проверьте параметры поиска.");
    return;
  }
  try {
    res.json(ListAutoSchool55CadetsResponse.parse(await loadCadets(query.data)));
  } catch (error) {
    requestError(req, "Failed to list AutoSchool 55 cadets", error);
    fail(res, 500, "Не удалось загрузить курсантов.");
  }
});

router.post(`${apiPrefix}/cadets`, async (req, res): Promise<void> => {
  const parsed = CreateAutoSchool55CadetBody.safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, "Проверьте поля карточки курсанта.");
    return;
  }
  try {
    const { medCertExpiresOn, ...fields } = parsed.data;
    const [cadet] = await db
      .insert(autoSchool55CadetsTable)
      .values({
        ...fields,
        instructorId: parsed.data.instructorId ?? null,
        totalHoursRequired: parsed.data.transmission === "AT" ? 54 : 56,
        hoursCompleted: parsed.data.hoursCompleted ?? 0,
        medCertExpiresOn: dateOnly(medCertExpiresOn),
        paidAmount: parsed.data.paidAmount ?? 0,
        telegramChatId: parsed.data.telegramChatId ?? null,
        qrSecret: randomBytes(32).toString("base64url"),
      })
      .returning();
    await notifyAdmin(`В автошколе создана карточка курсанта ${cadet.fullName}, договор ${cadet.contractNumber}.`);
    res.status(201).json(CreateAutoSchool55CadetResponse.parse(publicCadet(cadet)));
  } catch (error) {
    requestError(req, "Failed to create AutoSchool 55 cadet", error);
    if (error && typeof error === "object" && "code" in error && error.code === "23505") {
      fail(res, 409, "Номер договора, телефон или Telegram ID уже используется.");
      return;
    }
    fail(res, 500, "Не удалось создать карточку курсанта.");
  }
});

router.patch(`${apiPrefix}/cadets/:cadetId`, async (req, res): Promise<void> => {
  const params = UpdateAutoSchool55CadetParams.safeParse(req.params);
  const parsed = UpdateAutoSchool55CadetBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    fail(res, 400, "Проверьте данные карточки курсанта.");
    return;
  }
  try {
    const { medCertExpiresOn, ...fields } = parsed.data;
    const [cadet] = await db
      .update(autoSchool55CadetsTable)
      .set({
        ...fields,
        ...(fields.transmission
          ? { totalHoursRequired: fields.transmission === "AT" ? 54 : 56 }
          : {}),
        ...(medCertExpiresOn !== undefined
          ? { medCertExpiresOn: dateOnly(medCertExpiresOn) }
          : {}),
      })
      .where(eq(autoSchool55CadetsTable.id, params.data.cadetId))
      .returning();
    if (!cadet) {
      fail(res, 404, "Курсант не найден.");
      return;
    }
    res.json(UpdateAutoSchool55CadetResponse.parse(publicCadet(cadet)));
  } catch (error) {
    requestError(req, "Failed to update AutoSchool 55 cadet", error);
    fail(res, 500, "Не удалось обновить карточку курсанта.");
  }
});

router.get(`${apiPrefix}/instructors`, async (req, res): Promise<void> => {
  try {
    res.json(ListAutoSchool55InstructorsResponse.parse(await loadInstructors()));
  } catch (error) {
    requestError(req, "Failed to list AutoSchool 55 instructors", error);
    fail(res, 500, "Не удалось загрузить инструкторов.");
  }
});

router.post(`${apiPrefix}/instructors`, async (req, res): Promise<void> => {
  const parsed = CreateAutoSchool55InstructorBody.safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, "Проверьте данные инструктора и автомобиля.");
    return;
  }
  try {
    const [instructor] = await db
      .insert(autoSchool55InstructorsTable)
      .values(parsed.data)
      .returning({
        id: autoSchool55InstructorsTable.id,
        fullName: autoSchool55InstructorsTable.fullName,
        carModel: autoSchool55InstructorsTable.carModel,
        carPlate: autoSchool55InstructorsTable.carPlate,
        transmission: autoSchool55InstructorsTable.transmission,
        ratePerAcademicHour: autoSchool55InstructorsTable.ratePerAcademicHour,
        fuelNormLPer100Km: autoSchool55InstructorsTable.fuelNormLPer100Km,
        isActive: autoSchool55InstructorsTable.isActive,
      });
    res.status(201).json(CreateAutoSchool55InstructorResponse.parse(instructor));
  } catch (error) {
    requestError(req, "Failed to create AutoSchool 55 instructor", error);
    fail(res, 500, "Не удалось сохранить инструктора.");
  }
});

router.get(`${apiPrefix}/driving/slots`, async (req, res): Promise<void> => {
  const query = ListAutoSchool55DrivingSlotsQueryParams.safeParse(req.query);
  if (!query.success) {
    fail(res, 400, "Укажите корректный период расписания.");
    return;
  }
  try {
    const from = new Date(query.data.from);
    const to = new Date(query.data.to);
    if (to <= from || to.getTime() - from.getTime() > 32 * 24 * 60 * 60 * 1000) {
      fail(res, 400, "Период не должен превышать 32 дня.");
      return;
    }
    res.json(
      ListAutoSchool55DrivingSlotsResponse.parse(
        await loadDrivingSlots({ from, to, instructorId: query.data.instructorId }),
      ),
    );
  } catch (error) {
    requestError(req, "Failed to list AutoSchool 55 driving slots", error);
    fail(res, 500, "Не удалось загрузить расписание.");
  }
});

router.post(`${apiPrefix}/driving/slots`, async (req, res): Promise<void> => {
  const parsed = CreateAutoSchool55DrivingSlotBody.safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, "Проверьте данные слота.");
    return;
  }
  try {
    const [instructor] = await db
      .select({ id: autoSchool55InstructorsTable.id })
      .from(autoSchool55InstructorsTable)
      .where(
        and(
          eq(autoSchool55InstructorsTable.id, parsed.data.instructorId),
          eq(autoSchool55InstructorsTable.isActive, true),
        ),
      )
      .limit(1);
    if (!instructor) {
      fail(res, 404, "Активный инструктор не найден.");
      return;
    }
    const [slot] = await db
      .insert(autoSchool55DrivingSlotsTable)
      .values({
        instructorId: parsed.data.instructorId,
        slotStart: new Date(parsed.data.slotStart),
        academicHours: parsed.data.academicHours ?? 2,
        meetingPoint: parsed.data.meetingPoint,
        lessonTopic: parsed.data.lessonTopic ?? null,
      })
      .returning({ id: autoSchool55DrivingSlotsTable.id });
    const response = await getSlotResponse(slot.id);
    if (!response) {
      fail(res, 500, "Не удалось сформировать слот.");
      return;
    }
    res.status(201).json(CreateAutoSchool55DrivingSlotResponse.parse(response));
  } catch (error) {
    requestError(req, "Failed to create AutoSchool 55 driving slot", error);
    if (error && typeof error === "object" && "code" in error && error.code === "23505") {
      fail(res, 409, "У инструктора уже есть слот на это время.");
      return;
    }
    fail(res, 500, "Не удалось создать слот.");
  }
});

router.post(`${apiPrefix}/driving/book`, async (req, res): Promise<void> => {
  const parsed = BookAutoSchool55DrivingSlotBody.safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, "Выберите курсанта и свободный слот.");
    return;
  }
  try {
    const result = await reserveSlot(parsed.data.cadetId, parsed.data.slotId);
    if (result === "not-found") {
      fail(res, 404, "Курсант или слот не найдены.");
      return;
    }
    if (result === "blocked") {
      fail(res, 409, "Запись приостановлена из-за просроченного платежа.");
      return;
    }
    if (result === "unavailable") {
      fail(res, 409, "Слот уже занят или прошёл.");
      return;
    }
    const response = await getSlotResponse(parsed.data.slotId);
    if (!response) {
      fail(res, 404, "Слот не найден.");
      return;
    }
    res.json(BookAutoSchool55DrivingSlotResponse.parse(response));
  } catch (error) {
    requestError(req, "Failed to book AutoSchool 55 driving slot", error);
    fail(res, 500, "Не удалось забронировать слот.");
  }
});

router.post(`${apiPrefix}/driving/complete`, async (req, res): Promise<void> => {
  const parsed = CompleteAutoSchool55DrivingLessonBody.safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, "Предъявите действительный QR-код курсанта.");
    return;
  }
  try {
    const result = await db.transaction(async (tx) => {
      const [slot] = await tx
        .select()
        .from(autoSchool55DrivingSlotsTable)
        .where(eq(autoSchool55DrivingSlotsTable.id, parsed.data.slotId))
        .for("update")
        .limit(1);
      if (!slot) return "not-found" as const;
      if (slot.status !== "booked" || !slot.cadetId) return "completed" as const;

      const [cadet] = await tx
        .select()
        .from(autoSchool55CadetsTable)
        .where(eq(autoSchool55CadetsTable.id, slot.cadetId))
        .for("update")
        .limit(1);
      if (!cadet || !verifyCadetConfirmationCode(
        parsed.data.confirmationCode,
        cadet.id,
        slot.id,
        cadet.qrSecret,
      )) {
        return "invalid-qr" as const;
      }
      const completedAt = new Date();
      await tx
        .update(autoSchool55DrivingSlotsTable)
        .set({ status: "completed", completedAt })
        .where(
          and(
            eq(autoSchool55DrivingSlotsTable.id, slot.id),
            eq(autoSchool55DrivingSlotsTable.status, "booked"),
          ),
        );
      await tx
        .update(autoSchool55CadetsTable)
        .set({
          hoursCompleted: Math.min(
            cadet.totalHoursRequired,
            cadet.hoursCompleted + slot.academicHours,
          ),
        })
        .where(eq(autoSchool55CadetsTable.id, cadet.id));
      return "ok" as const;
    });
    if (result === "not-found") {
      fail(res, 404, "Занятие не найдено.");
      return;
    }
    if (result === "completed") {
      fail(res, 409, "Это занятие уже завершено.");
      return;
    }
    if (result === "invalid-qr") {
      fail(res, 400, "QR-код недействителен или истёк.");
      return;
    }
    const response = await getSlotResponse(parsed.data.slotId);
    if (!response) {
      fail(res, 404, "Занятие не найдено.");
      return;
    }
    res.json(CompleteAutoSchool55DrivingLessonResponse.parse(response));
  } catch (error) {
    requestError(req, "Failed to complete AutoSchool 55 lesson", error);
    fail(res, 500, "Не удалось завершить занятие.");
  }
});

router.get(`${apiPrefix}/cadets/:cadetId/driving-record`, async (req, res): Promise<void> => {
  const params = GetAutoSchool55DrivingRecordParams.safeParse(req.params);
  if (!params.success) {
    fail(res, 400, "Некорректный номер курсанта.");
    return;
  }
  try {
    const record = await loadDrivingRecord(params.data.cadetId);
    if (!record) {
      fail(res, 404, "Курсант не найден.");
      return;
    }
    res.json(GetAutoSchool55DrivingRecordResponse.parse(record));
  } catch (error) {
    requestError(req, "Failed to load AutoSchool 55 driving record", error);
    fail(res, 500, "Не удалось сформировать книжку вождения.");
  }
});

router.get(`${apiPrefix}/installments`, async (req, res): Promise<void> => {
  try {
    res.json(ListAutoSchool55InstallmentsResponse.parse(await loadInstallments()));
  } catch (error) {
    requestError(req, "Failed to list AutoSchool 55 installments", error);
    fail(res, 500, "Не удалось загрузить график платежей.");
  }
});

router.post(`${apiPrefix}/installments`, async (req, res): Promise<void> => {
  const parsed = CreateAutoSchool55InstallmentBody.safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, "Проверьте сумму, дату и назначение взноса.");
    return;
  }
  try {
    const [cadet] = await db
      .select()
      .from(autoSchool55CadetsTable)
      .where(eq(autoSchool55CadetsTable.id, parsed.data.cadetId))
      .limit(1);
    if (!cadet) {
      fail(res, 404, "Курсант не найден.");
      return;
    }
    const scheduled = await db
      .select({ total: sql<number>`coalesce(sum(${autoSchool55InstallmentsTable.amountRub}), 0)::int` })
      .from(autoSchool55InstallmentsTable)
      .where(eq(autoSchool55InstallmentsTable.cadetId, cadet.id));
    if (Number(scheduled[0]?.total ?? 0) + parsed.data.amountRub > cadet.totalContractPrice) {
      fail(res, 409, "Сумма графика превышает стоимость договора.");
      return;
    }
    const [installment] = await db
      .insert(autoSchool55InstallmentsTable)
      .values({
        ...parsed.data,
        dueDate: dateOnly(parsed.data.dueDate) ?? "",
      })
      .returning({ id: autoSchool55InstallmentsTable.id });
    const [nextPayment] = await db
      .select({ dueDate: autoSchool55InstallmentsTable.dueDate })
      .from(autoSchool55InstallmentsTable)
      .where(
        and(
          eq(autoSchool55InstallmentsTable.cadetId, cadet.id),
          or(
            eq(autoSchool55InstallmentsTable.status, "pending"),
            eq(autoSchool55InstallmentsTable.status, "reported"),
            eq(autoSchool55InstallmentsTable.status, "overdue"),
            eq(autoSchool55InstallmentsTable.status, "rejected"),
          ),
          gte(autoSchool55InstallmentsTable.dueDate, omskToday()),
        ),
      )
      .orderBy(asc(autoSchool55InstallmentsTable.dueDate))
      .limit(1);
    await db
      .update(autoSchool55CadetsTable)
      .set({ nextPaymentDue: nextPayment?.dueDate ?? null })
      .where(eq(autoSchool55CadetsTable.id, cadet.id));
    const response = await loadInstallments().then((items) => items.find((item) => item.id === installment.id));
    if (!response) {
      fail(res, 500, "Не удалось сформировать взнос.");
      return;
    }
    res.status(201).json(CreateAutoSchool55InstallmentResponse.parse(response));
  } catch (error) {
    requestError(req, "Failed to create AutoSchool 55 installment", error);
    fail(res, 500, "Не удалось добавить взнос.");
  }
});

router.post(`${apiPrefix}/installments/:installmentId/decision`, async (req, res): Promise<void> => {
  const params = DecideAutoSchool55InstallmentParams.safeParse(req.params);
  const parsed = DecideAutoSchool55InstallmentBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    fail(res, 400, "Выберите корректное решение по взносу.");
    return;
  }
  try {
    const result = await decideInstallment(
      params.data.installmentId,
      parsed.data.decision,
      parsed.data.paidAt ? new Date(parsed.data.paidAt) : null,
    );
    if (!result.installment) {
      fail(res, 404, "Взнос не найден или не может быть обработан повторно.");
      return;
    }
    res.json(DecideAutoSchool55InstallmentResponse.parse(result.installment));
  } catch (error) {
    requestError(req, "Failed to decide AutoSchool 55 installment", error);
    fail(res, 500, "Не удалось обновить статус взноса.");
  }
});

router.get(`${apiPrefix}/readiness`, async (req, res): Promise<void> => {
  try {
    res.json(ListAutoSchool55ExamReadinessResponse.parse(await loadExamReadiness()));
  } catch (error) {
    requestError(req, "Failed to load AutoSchool 55 exam readiness", error);
    fail(res, 500, "Не удалось проверить допуск к экзамену.");
  }
});

router.get(`${apiPrefix}/fuel-logs`, async (req, res): Promise<void> => {
  try {
    res.json(ListAutoSchool55FuelLogsResponse.parse(await loadFuelLogs()));
  } catch (error) {
    requestError(req, "Failed to list AutoSchool 55 fuel logs", error);
    fail(res, 500, "Не удалось загрузить путевые листы.");
  }
});

router.post(`${apiPrefix}/fuel-logs`, async (req, res): Promise<void> => {
  const parsed = CreateAutoSchool55FuelLogBody.safeParse(req.body);
  if (!parsed.success || (parsed.success && parsed.data.odometerEnd < parsed.data.odometerStart)) {
    fail(res, 400, "Проверьте одометр и объём топлива.");
    return;
  }
  try {
    const [instructor] = await db
      .select({ id: autoSchool55InstructorsTable.id })
      .from(autoSchool55InstructorsTable)
      .where(eq(autoSchool55InstructorsTable.id, parsed.data.instructorId))
      .limit(1);
    if (!instructor) {
      fail(res, 404, "Инструктор не найден.");
      return;
    }
    const [log] = await db
      .insert(autoSchool55FuelLogsTable)
      .values({
        ...parsed.data,
        shiftDate: dateOnly(parsed.data.shiftDate) ?? "",
      })
      .returning({ id: autoSchool55FuelLogsTable.id });
    const response = await loadFuelLogs().then((items) => items.find((item) => item.id === log.id));
    if (!response) {
      fail(res, 500, "Не удалось сформировать запись путевого листа.");
      return;
    }
    res.status(201).json(CreateAutoSchool55FuelLogResponse.parse(response));
  } catch (error) {
    requestError(req, "Failed to create AutoSchool 55 fuel log", error);
    fail(res, 500, "Не удалось сохранить пробег и ГСМ.");
  }
});

router.get(`${apiPrefix}/payroll`, async (req, res): Promise<void> => {
  const query = GetAutoSchool55PayrollQueryParams.safeParse(req.query);
  if (!query.success) {
    fail(res, 400, "Укажите месяц в формате ГГГГ-ММ.");
    return;
  }
  try {
    res.json(GetAutoSchool55PayrollResponse.parse(await loadPayroll(query.data.month)));
  } catch (error) {
    requestError(req, "Failed to calculate AutoSchool 55 payroll", error);
    fail(res, 500, "Не удалось рассчитать ведомость.");
  }
});

export default router;
