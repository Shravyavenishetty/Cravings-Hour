import type { ClientSession } from 'mongoose';
import type { Request } from 'express';
import { AuditLog } from '../models/AuditLog';

interface AuditActor {
  id: string;
  name: string;
  email: string;
}

interface AuditInput {
  req: Request;
  actor?: AuditActor;
  action: string;
  entityType: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
  reason?: string;
  session?: ClientSession;
}

export async function writeAuditLog(input: AuditInput): Promise<void> {
  const { req, session, actor: explicitActor, ...data } = input;
  const actor = explicitActor ?? req.user;

  if (!actor) {
    throw new Error('Audit actor is required');
  }

  await AuditLog.create(
    [
      {
        actorId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        ...data,
      },
    ],
    session ? { session } : {},
  );
}
