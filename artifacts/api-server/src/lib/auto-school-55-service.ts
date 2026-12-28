import { and, asc, eq, gte, isNull, lt, lte, or, sql } from "drizzle-orm";
import {
  autoSchool55CadetsTable,
  autoSchool55DrivingSlotsTable,
  autoSchool55FuelLogsTable,
  autoSchool55InstallmentsTable,
  autoSchool55InstructorsTable,
  db,
} from "@workspace/db";

export function omskToday(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Omsk",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function omskDateOffset(offsetDays: number): string {
  const [year, month, day] = omskToday().split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + offsetDays, 12))
    .toISOString()
    .slice(0, 10);
}

export function medCertIsValid(expiresOn: string | null): boolean {
  return Boolean(expiresOn && expiresOn >= omskToday());
}

export function publicCadet(cadet: typeof autoSchool55CadetsTable.$inferSelect) {
  const { qrSecret: _qrSecret, ...safe } = cadet;
  return { ...safe, medCertValid: medCertIsValid(cadet.medCertExpiresOn) };
}

export function cadetIsExamReady(cadet: typeof autoSchool55CadetsTable.$inferSelect): boolean {
  return (
    cadet.hoursCompleted >= cadet.totalHoursRequired &&
    medCertIsValid(cadet.medCertExpiresOn) &&
    cadet.internalTheoryPassed &&
    cadet.paidAmount >= cadet.totalContractPrice
  );
}

export async function loadCadets(filters?: { q?: string; branch?: string }) {
  const conditions = [];
  if (filters?.branch) conditions.push(eq(autoSchool55CadetsTable.branchName, filters.branch));
  if (filters?.q) {
    const escaped = filters.q.replace(/[\\%_]/g, "\\$&");
    conditions.push(
      or(
        sql`${autoSchool55CadetsTable.fullName} ILIKE ${`%${escaped}%`}`,
        sql`${autoSchool55CadetsTable.contractNumber} ILIKE ${`%${escaped}%`}`,
        sql`${autoSchool55CadetsTable.phone} ILIKE ${`%${escaped}%`}`,
      )!,
    );
  }
  const rows = await db
    .select()
    .from(autoSchool55CadetsTable)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(asc(autoSchool55CadetsTable.groupNumber), asc(autoSchool55CadetsTable.fullName));
  return rows.map(publicCadet);
}

export async function loadInstructors() {
  return db
    .select({
      id: autoSchool55InstructorsTable.id,
      fullName: autoSchool55InstructorsTable.fullName,
      carModel: autoSchool55InstructorsTable.carModel,
      carPlate: autoSchool55InstructorsTable.carPlate,
      transmission: autoSchool55InstructorsTable.transmission,
      ratePerAcademicHour: autoSchool55InstructorsTable.ratePerAcademicHour,
      fuelNormLPer100Km: autoSchool55InstructorsTable.fuelNormLPer100Km,
      isActive: autoSchool55InstructorsTable.isActive,
    })
    .from(autoSchool55InstructorsTable)
    .orderBy(asc(autoSchool55InstructorsTable.fullName));
}

export async function loadDrivingSlots(range: {
  from: Date;
  to: Date;
  instructorId?: string;
}) {
  const conditions = [
    gte(autoSchool55DrivingSlotsTable.slotStart, range.from),
    lt(autoSchool55DrivingSlotsTable.slotStart, range.to),
  ];
  if (range.instructorId) {
    conditions.push(eq(autoSchool55DrivingSlotsTable.instructorId, range.instructorId));
  }
  const rows = await db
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
    .where(and(...conditions))
    .orderBy(asc(autoSchool55DrivingSlotsTable.slotStart));
  return rows;
}

export async function loadInstallments() {
  const rows = await db
    .select({
      id: autoSchool55InstallmentsTable.id,
      cadetId: autoSchool55InstallmentsTable.cadetId,
      cadetName: autoSchool55CadetsTable.fullName,
      amountRub: autoSchool55InstallmentsTable.amountRub,
      dueDate: autoSchool55InstallmentsTable.dueDate,
      paidAt: autoSchool55InstallmentsTable.paidAt,
      purpose: autoSchool55InstallmentsTable.purpose,
      status: autoSchool55InstallmentsTable.status,
      createdAt: autoSchool55InstallmentsTable.createdAt,
    })
    .from(autoSchool55InstallmentsTable)
    .innerJoin(
      autoSchool55CadetsTable,
      eq(autoSchool55InstallmentsTable.cadetId, autoSchool55CadetsTable.id),
    )
    .orderBy(asc(autoSchool55InstallmentsTable.dueDate));
  const today = omskToday();
  return rows.map((row) => ({
    ...row,
    status: row.status === "pending" && row.dueDate < today ? "overdue" : row.status,
  }));
}

export async function loadExamReadiness() {
  const cadets = await db
    .select()
    .from(autoSchool55CadetsTable)
    .orderBy(asc(autoSchool55CadetsTable.branchName), asc(autoSchool55CadetsTable.groupNumber));
  return cadets.map((cadet) => {
    const hoursReady = cadet.hoursCompleted >= cadet.totalHoursRequired;
    const medicalReady = medCertIsValid(cadet.medCertExpiresOn);
    const theoryReady = cadet.internalTheoryPassed;
    const paymentReady = cadet.paidAmount >= cadet.totalContractPrice;
    return {
      cadetId: cadet.id,
      contractNumber: cadet.contractNumber,
      fullName: cadet.fullName,
      branchName: cadet.branchName,
      groupNumber: cadet.groupNumber,
      hoursCompleted: cadet.hoursCompleted,
      hoursRequired: cadet.totalHoursRequired,
      hoursReady,
      medCertExpiresOn: cadet.medCertExpiresOn,
      medicalReady,
      internalTheoryPassed: cadet.internalTheoryPassed,
      theoryReady,
      totalContractPrice: cadet.totalContractPrice,
      paidAmount: cadet.paidAmount,
      paymentReady,
      eligible: hoursReady && medicalReady && theoryReady && paymentReady,
      examSubmittedAt: cadet.examSubmittedAt,
    };
  });
}

export async function loadFuelLogs() {
  const rows = await db
    .select({
      id: autoSchool55FuelLogsTable.id,
      instructorId: autoSchool55FuelLogsTable.instructorId,
      shiftDate: autoSchool55FuelLogsTable.shiftDate,
      odometerStart: autoSchool55FuelLogsTable.odometerStart,
      odometerEnd: autoSchool55FuelLogsTable.odometerEnd,
      fuelLiters: autoSchool55FuelLogsTable.fuelLiters,
      fuelNormLPer100Km: autoSchool55InstructorsTable.fuelNormLPer100Km,
      createdAt: autoSchool55FuelLogsTable.createdAt,
    })
    .from(autoSchool55FuelLogsTable)
    .innerJoin(
      autoSchool55InstructorsTable,
      eq(autoSchool55FuelLogsTable.instructorId, autoSchool55InstructorsTable.id),
    )
    .orderBy(asc(autoSchool55FuelLogsTable.shiftDate));
  return rows.map(({ fuelNormLPer100Km, ...row }) => {
    const distanceKm = row.odometerEnd - row.odometerStart;
    const expectedFuelLiters = Number(((distanceKm * fuelNormLPer100Km) / 100).toFixed(2));
    return {
      ...row,
      distanceKm,
      expectedFuelLiters,
      varianceLiters: Number((row.fuelLiters - expectedFuelLiters).toFixed(2)),
    };
  });
}

export async function loadPayroll(month: string) {
  const start = new Date(`${month}-01T00:00:00.000Z`);
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
  const rows = await db
    .select({
      instructorId: autoSchool55InstructorsTable.id,
      instructorName: autoSchool55InstructorsTable.fullName,
      ratePerAcademicHour: autoSchool55InstructorsTable.ratePerAcademicHour,
      slotHours: autoSchool55DrivingSlotsTable.academicHours,
    })
    .from(autoSchool55InstructorsTable)
    .leftJoin(
      autoSchool55DrivingSlotsTable,
      and(
        eq(autoSchool55DrivingSlotsTable.instructorId, autoSchool55InstructorsTable.id),
        eq(autoSchool55DrivingSlotsTable.status, "completed"),
        gte(autoSchool55DrivingSlotsTable.completedAt, start),
        lt(autoSchool55DrivingSlotsTable.completedAt, end),
      ),
    )
    .orderBy(asc(autoSchool55InstructorsTable.fullName));
  const payroll = new Map<string, {
    instructorId: string;
    instructorName: string;
    completedLessons: number;
    academicHours: number;
    ratePerAcademicHour: number;
    amountRub: number;
  }>();
  for (const row of rows) {
    const item = payroll.get(row.instructorId) ?? {
      instructorId: row.instructorId,
      instructorName: row.instructorName,
      completedLessons: 0,
      academicHours: 0,
      ratePerAcademicHour: row.ratePerAcademicHour,
      amountRub: 0,
    };
    if (row.slotHours) {
      item.completedLessons += 1;
      item.academicHours += row.slotHours;
      item.amountRub += row.slotHours * row.ratePerAcademicHour;
    }
    payroll.set(row.instructorId, item);
  }
  return [...payroll.values()];
}

export async function loadDrivingRecord(cadetId: string) {
  const [cadet] = await db
    .select()
    .from(autoSchool55CadetsTable)
    .where(eq(autoSchool55CadetsTable.id, cadetId))
    .limit(1);
  if (!cadet) return null;

  const [instructor] = cadet.instructorId
    ? await db
        .select({
          id: autoSchool55InstructorsTable.id,
          fullName: autoSchool55InstructorsTable.fullName,
          carModel: autoSchool55InstructorsTable.carModel,
          carPlate: autoSchool55InstructorsTable.carPlate,
          transmission: autoSchool55InstructorsTable.transmission,
          ratePerAcademicHour: autoSchool55InstructorsTable.ratePerAcademicHour,
          fuelNormLPer100Km: autoSchool55InstructorsTable.fuelNormLPer100Km,
          isActive: autoSchool55InstructorsTable.isActive,
        })
        .from(autoSchool55InstructorsTable)
        .where(eq(autoSchool55InstructorsTable.id, cadet.instructorId))
        .limit(1)
    : [null];

  const completedLessons = await db
    .select({
      id: autoSchool55DrivingSlotsTable.id,
      slotStart: autoSchool55DrivingSlotsTable.slotStart,
      academicHours: autoSchool55DrivingSlotsTable.academicHours,
      meetingPoint: autoSchool55DrivingSlotsTable.meetingPoint,
      lessonTopic: autoSchool55DrivingSlotsTable.lessonTopic,
      instructorName: autoSchool55InstructorsTable.fullName,
      carModel: autoSchool55InstructorsTable.carModel,
      carPlate: autoSchool55InstructorsTable.carPlate,
    })
    .from(autoSchool55DrivingSlotsTable)
    .innerJoin(
      autoSchool55InstructorsTable,
      eq(autoSchool55DrivingSlotsTable.instructorId, autoSchool55InstructorsTable.id),
    )
    .where(
      and(
        eq(autoSchool55DrivingSlotsTable.cadetId, cadetId),
        eq(autoSchool55DrivingSlotsTable.status, "completed"),
      ),
    )
    .orderBy(asc(autoSchool55DrivingSlotsTable.slotStart));

  return {
    cadet: publicCadet(cadet),
    instructor: instructor ?? null,
    completedLessons: completedLessons.map((lesson) => ({ ...lesson, confirmed: true })),
  };
}

export async function loadStudentDashboard(cadetId: string) {
  const [cadet] = await db
    .select()
    .from(autoSchool55CadetsTable)
    .where(eq(autoSchool55CadetsTable.id, cadetId))
    .limit(1);
  if (!cadet) return null;

  const now = new Date();
  const end = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const upcomingSlots = await loadDrivingSlots({ from: now, to: end });
  const ownSlots = upcomingSlots.filter((slot) => slot.cadetId === cadetId || slot.status === "available");
  const installments = (await loadInstallments()).filter((item) => item.cadetId === cadetId);
  const record = await loadDrivingRecord(cadetId);
  return {
    cadet: publicCadet(cadet),
    upcomingSlots: ownSlots,
    installments,
    completedLessons: record?.completedLessons ?? [],
  };
}

export async function dashboardMetrics() {
  const cadets = await db.select().from(autoSchool55CadetsTable);
  const now = new Date();
  const dayStart = new Date(`${omskToday()}T00:00:00+06:00`);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  const upcoming = await loadDrivingSlots({
    from: now,
    to: new Date(now.getTime() + 24 * 60 * 60 * 1000),
  });
  const todaySlots = await db
    .select()
    .from(autoSchool55DrivingSlotsTable)
    .where(
      and(
        gte(autoSchool55DrivingSlotsTable.slotStart, dayStart),
        lt(autoSchool55DrivingSlotsTable.slotStart, dayEnd),
        or(
          eq(autoSchool55DrivingSlotsTable.status, "booked"),
          eq(autoSchool55DrivingSlotsTable.status, "completed"),
        ),
      ),
    );
  const fiveDaysAgo = omskDateOffset(-5);
  const overdue = await db
    .select({ total: sql<number>`coalesce(sum(${autoSchool55InstallmentsTable.amountRub}), 0)::int` })
    .from(autoSchool55InstallmentsTable)
    .where(
      and(
        or(
          eq(autoSchool55InstallmentsTable.status, "pending"),
          eq(autoSchool55InstallmentsTable.status, "reported"),
          eq(autoSchool55InstallmentsTable.status, "overdue"),
          eq(autoSchool55InstallmentsTable.status, "rejected"),
        ),
        lte(autoSchool55InstallmentsTable.dueDate, fiveDaysAgo),
      ),
    );
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const collected = await db
    .select({ total: sql<number>`coalesce(sum(${autoSchool55InstallmentsTable.amountRub}), 0)::int` })
    .from(autoSchool55InstallmentsTable)
    .where(
      and(
        eq(autoSchool55InstallmentsTable.status, "confirmed"),
        gte(autoSchool55InstallmentsTable.paidAt, monthStart),
      ),
    );
  const readiness = cadets.filter(cadetIsExamReady).length;
  return {
    cadetsCount: cadets.length,
    activeLessonsToday: todaySlots.length,
    overdueDebtRub: Number(overdue[0]?.total ?? 0),
    collectedMonthRub: Number(collected[0]?.total ?? 0),
    examReadyCount: readiness,
    upcomingLessons: upcoming.filter((slot) => slot.status === "booked").slice(0, 8),
  };
}

export async function refreshCadetDebtBlocks(): Promise<{ checkedInstallments: number; blockedCadets: number }> {
  const dueBefore = omskDateOffset(-5);
  return db.transaction(async (tx) => {
    const overdue = await tx
      .select({ cadetId: autoSchool55InstallmentsTable.cadetId })
      .from(autoSchool55InstallmentsTable)
      .where(
        and(
          or(
            eq(autoSchool55InstallmentsTable.status, "pending"),
            eq(autoSchool55InstallmentsTable.status, "reported"),
            eq(autoSchool55InstallmentsTable.status, "overdue"),
            eq(autoSchool55InstallmentsTable.status, "rejected"),
          ),
          lte(autoSchool55InstallmentsTable.dueDate, dueBefore),
        ),
      );
    const cadetIds = [...new Set(overdue.map((item) => item.cadetId))];
    if (cadetIds.length) {
      await tx
        .update(autoSchool55InstallmentsTable)
        .set({ status: "overdue" })
        .where(
          and(
            lte(autoSchool55InstallmentsTable.dueDate, dueBefore),
            eq(autoSchool55InstallmentsTable.status, "pending"),
          ),
        );
      for (const cadetId of cadetIds) {
        await tx
          .update(autoSchool55CadetsTable)
          .set({ isBlockedByDebt: true })
          .where(eq(autoSchool55CadetsTable.id, cadetId));
      }
    }
    const cadets = await tx.select({ id: autoSchool55CadetsTable.id }).from(autoSchool55CadetsTable);
    for (const cadet of cadets) {
      const [stillOverdue] = await tx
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
            ),
            lte(autoSchool55InstallmentsTable.dueDate, dueBefore),
          ),
        )
        .limit(1);
      if (!stillOverdue) {
        await tx
          .update(autoSchool55CadetsTable)
          .set({ isBlockedByDebt: false })
          .where(eq(autoSchool55CadetsTable.id, cadet.id));
      }
    }
    return { checkedInstallments: overdue.length, blockedCadets: cadetIds.length };
  });
}

export async function pendingInstallmentsDueSoon() {
  return db
    .select({
      installmentId: autoSchool55InstallmentsTable.id,
      cadetId: autoSchool55CadetsTable.id,
      chatId: autoSchool55CadetsTable.telegramChatId,
      amountRub: autoSchool55InstallmentsTable.amountRub,
      dueDate: autoSchool55InstallmentsTable.dueDate,
      reminderSentAt: autoSchool55InstallmentsTable.reminderSentAt,
      purpose: autoSchool55InstallmentsTable.purpose,
    })
    .from(autoSchool55InstallmentsTable)
    .innerJoin(
      autoSchool55CadetsTable,
      eq(autoSchool55InstallmentsTable.cadetId, autoSchool55CadetsTable.id),
    )
    .where(
      and(
        eq(autoSchool55InstallmentsTable.status, "pending"),
        eq(autoSchool55InstallmentsTable.dueDate, omskDateOffset(3)),
        isNull(autoSchool55InstallmentsTable.reminderSentAt),
      ),
    );
}

export async function pendingLessonsForReminder() {
  const now = new Date();
  const from = new Date(now.getTime() + 23 * 60 * 60 * 1000);
  const to = new Date(now.getTime() + 25 * 60 * 60 * 1000);
  return db
    .select({
      slotId: autoSchool55DrivingSlotsTable.id,
      cadetId: autoSchool55CadetsTable.id,
      chatId: autoSchool55CadetsTable.telegramChatId,
      slotStart: autoSchool55DrivingSlotsTable.slotStart,
      meetingPoint: autoSchool55DrivingSlotsTable.meetingPoint,
      reminderSentAt: autoSchool55DrivingSlotsTable.reminderSentAt,
    })
    .from(autoSchool55DrivingSlotsTable)
    .innerJoin(
      autoSchool55CadetsTable,
      eq(autoSchool55DrivingSlotsTable.cadetId, autoSchool55CadetsTable.id),
    )
    .where(
      and(
        eq(autoSchool55DrivingSlotsTable.status, "booked"),
        gte(autoSchool55DrivingSlotsTable.slotStart, from),
        lt(autoSchool55DrivingSlotsTable.slotStart, to),
        isNull(autoSchool55DrivingSlotsTable.reminderSentAt),
        sql`${autoSchool55CadetsTable.telegramChatId} IS NOT NULL`,
      ),
    );
}

export async function markInstallmentReminderSent(installmentId: string) {
  await db
    .update(autoSchool55InstallmentsTable)
    .set({ reminderSentAt: new Date() })
    .where(
      and(
        eq(autoSchool55InstallmentsTable.id, installmentId),
        sql`${autoSchool55InstallmentsTable.reminderSentAt} IS NULL`,
      ),
    );
}

export async function markLessonReminderSent(slotId: string) {
  await db
    .update(autoSchool55DrivingSlotsTable)
    .set({ reminderSentAt: new Date() })
    .where(
      and(
        eq(autoSchool55DrivingSlotsTable.id, slotId),
        isNull(autoSchool55DrivingSlotsTable.reminderSentAt),
      ),
    );
}

