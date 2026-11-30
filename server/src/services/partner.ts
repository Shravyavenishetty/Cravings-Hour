import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import type { ClientSession } from 'mongoose';
import { Partner } from '../models/Partner';
import { User } from '../models/User';
import { conflict, notFound } from '../utils/errors';

export interface CreatePartnerInput {
  fullName: string;
  phone: string;
  email?: string;
  joiningDate?: Date;
  notes?: string;
  createLogin?: boolean;
  password?: string;
}

export interface UpdatePartnerInput {
  fullName?: string;
  phone?: string;
  email?: string;
  joiningDate?: Date;
  notes?: string;
}

async function nextPartnerCode(session: ClientSession): Promise<string> {
  const partners = await Partner.find({ code: /^P\d+$/ })
    .select('code')
    .sort({ code: -1 })
    .session(session)
    .lean();

  const highest = partners.reduce((max, partner) => {
    const value = Number.parseInt(partner.code.slice(1), 10);
    return Number.isFinite(value) ? Math.max(max, value) : max;
  }, 0);

  return `P${String(highest + 1).padStart(3, '0')}`;
}

export async function createPartner(input: CreatePartnerInput): Promise<Record<string, unknown>> {
  const session = await mongoose.startSession();

  try {
    let created: Record<string, unknown> | undefined;

    await session.withTransaction(async () => {
      const code = await nextPartnerCode(session);

      const [partner] = await Partner.create(
        [
          {
            code,
            fullName: input.fullName,
            phone: input.phone,
            email: input.email,
            joiningDate: input.joiningDate ?? new Date(),
            notes: input.notes,
            status: 'active',
            userId: null,
          },
        ],
        { session },
      );

      if (input.createLogin) {
        if (!input.email || !input.password) {
          throw conflict('Email and password are required to create a login');
        }

        const existing = await User.findOne({ email: input.email }).session(session);
        if (existing) throw conflict('A login with this email already exists');

        const passwordHash = await bcrypt.hash(input.password, 12);
        const [user] = await User.create(
          [
            {
              name: input.fullName,
              email: input.email,
              passwordHash,
              partnerId: partner._id,
              role: 'partner',
              status: 'active',
            },
          ],
          { session },
        );

        partner.userId = user._id;
        await partner.save({ session });
      }

      created = partner.toObject() as unknown as Record<string, unknown>;
    });

    return created!;
  } finally {
    await session.endSession();
  }
}

export async function updatePartner(
  partnerId: string,
  input: UpdatePartnerInput,
): Promise<{ before: Record<string, unknown>; after: Record<string, unknown> }> {
  const partner = await Partner.findById(partnerId);
  if (!partner) throw notFound('Partner not found');

  const before = partner.toObject() as unknown as Record<string, unknown>;
  Object.assign(partner, input);
  await partner.save();

  return { before, after: partner.toObject() as unknown as Record<string, unknown> };
}

export async function setPartnerStatus(
  partnerId: string,
  status: 'active' | 'inactive',
): Promise<{ before: Record<string, unknown>; after: Record<string, unknown> }> {
  const session = await mongoose.startSession();

  try {
    let result: { before: Record<string, unknown>; after: Record<string, unknown> } | undefined;

    await session.withTransaction(async () => {
      const partner = await Partner.findById(partnerId).session(session);
      if (!partner) throw notFound('Partner not found');

      const before = partner.toObject() as unknown as Record<string, unknown>;
      partner.status = status;
      await partner.save({ session });

      if (partner.userId) {
        await User.updateOne({ _id: partner.userId }, { $set: { status } }, { session });
      }

      result = { before, after: partner.toObject() as unknown as Record<string, unknown> };
    });

    return result!;
  } finally {
    await session.endSession();
  }
}
