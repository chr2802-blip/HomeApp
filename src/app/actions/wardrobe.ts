"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireHomeUser } from "@/lib/auth";
import { ownDb } from "@/lib/own-db";
import { readForm, requiredText } from "@/lib/form";
import { homeDb } from "@/lib/home-db";
import { readPhotoChoice } from "@/lib/photos";
import { PHOTO_FIELD } from "@/lib/photo-file";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { sayIn, type Say } from "@/lib/copy/say";
import { WARDROBE } from "@/lib/copy/wardrobe";
import { readDay, readKind, readOccasion, readPrice, readSeason } from "@/lib/wardrobe";
import type { HomeLanguage } from "@prisma/client";

function pieceSchema(say: Say) {
  return z.object({ name: requiredText(say(WARDROBE.nameRequired)) });
}

/** Everything a sheet sends beside the name, read and refused together. */
function readDetails(formData: FormData, say: Say) {
  const price = readPrice(formData.get("price"));
  if (price === undefined) return { ok: false as const, error: say(WARDROBE.priceInvalid) };
  const boughtOn = readDay(formData.get("boughtOn"));
  if (boughtOn === undefined) return { ok: false as const, error: say(WARDROBE.dayInvalid) };
  return {
    ok: true as const,
    kind: readKind(formData.get("kind")),
    season: readSeason(formData.get("season")),
    occasion: readOccasion(formData.get("occasion")),
    price,
    boughtOn,
  };
}

/**
 * Removes a piece's picture once nothing points at it. The picture is filed under
 * whichever home was on screen when it was chosen — not necessarily the one on screen
 * now — so it is found by id and deleted through its own home.
 */
async function discardWardrobePhoto(photoId: string | null) {
  if (!photoId) return;
  // eslint-disable-next-line no-restricted-syntax -- a person's own picture may be filed under any of their homes; only its home is read, to delete it through homeDb
  const photo = await prisma.photo.findUnique({ where: { id: photoId }, select: { homeId: true } });
  if (photo) await homeDb(photo.homeId).photo.deleteMany({ where: { id: photoId } });
}

/**
 * The picture a sheet is attaching. A new one must have been uploaded in the home on
 * screen, like every upload; the one the piece already has is kept wherever it is filed.
 */
async function readWardrobePhoto(formData: FormData, homeId: string, language: HomeLanguage, current: string | null) {
  const raw = formData.get(PHOTO_FIELD);
  if (raw !== null && current && String(raw).trim() === current) return { ok: true as const, photoId: current };
  return readPhotoChoice(formData, homeId, language);
}

function refreshWardrobe() {
  revalidatePath("/wardrobe");
}

export async function createWardrobeItem(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const form = readForm(pieceSchema(say), formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);
  const details = readDetails(formData, say);
  if (!details.ok) return fail(details.error);
  const photo = await readPhotoChoice(formData, user.homeId, user.homeLanguage);
  if (!photo.ok) return fail(photo.error);

  await ownDb(user.id).wardrobeItem.create({
    data: {
      ownerId: user.id,
      name: form.fields.name,
      kind: details.kind ?? "TOP",
      season: details.season ?? "ALL_YEAR",
      occasion: details.occasion ?? "BOTH",
      price: details.price,
      boughtOn: details.boughtOn,
      photoId: photo.photoId ?? null,
    },
  });
  refreshWardrobe();
  return ok();
}

export async function updateWardrobeItem(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const db = ownDb(user.id);
  // Another person's piece is simply not found: the owner is in the query.
  const piece = await db.wardrobeItem.findUnique({ where: { id: String(formData.get("id")) } });
  if (!piece) return fail(say(WARDROBE.gone));

  const form = readForm(pieceSchema(say), formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);
  const details = readDetails(formData, say);
  if (!details.ok) return fail(details.error);
  const photo = await readWardrobePhoto(formData, user.homeId, user.homeLanguage, piece.photoId);
  if (!photo.ok) return fail(photo.error);

  await db.wardrobeItem.update({
    where: { id: piece.id },
    data: {
      name: form.fields.name,
      ...(details.kind ? { kind: details.kind } : {}),
      ...(details.season ? { season: details.season } : {}),
      ...(details.occasion ? { occasion: details.occasion } : {}),
      price: details.price,
      boughtOn: details.boughtOn,
      ...(photo.photoId !== undefined ? { photoId: photo.photoId } : {}),
    },
  });
  if (photo.photoId !== undefined && photo.photoId !== piece.photoId) await discardWardrobePhoto(piece.photoId);
  refreshWardrobe();
  return ok();
}

export async function deleteWardrobeItem(formData: FormData) {
  const user = await requireHomeUser();
  const db = ownDb(user.id);
  const piece = await db.wardrobeItem.findUnique({ where: { id: String(formData.get("id")) } });
  if (!piece) return;
  await db.wardrobeItem.delete({ where: { id: piece.id } });
  await discardWardrobePhoto(piece.photoId);
  refreshWardrobe();
}
