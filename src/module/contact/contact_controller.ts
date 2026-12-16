import { prisma } from "../../util/prisma.util.ts";
import type { Request, Response } from "express";
import { sendSuccess } from "../../middleware/response_hanlder.ts";
import type { CreateContactBody } from "./contact_validate.ts";

//logic

const createContactMessage = async (body: CreateContactBody, userId?: number) => {
  const contact = await prisma.contactMessage.create({
    data: {
      title: body.title,
      message: body.message,
      userId: userId ?? null,
    },
  });
  return {
    id: contact.id,
    title: contact.title,
    message: contact.message,
    createdAt: contact.createdAt,
  };
};

//controller

const postContactUs = async (req: Request, res: Response) => {
  const body = req.body as CreateContactBody;
  const data = await createContactMessage(body, req.user?.userId);
  sendSuccess(res, data, { statusCode: 201 });
};

export default {
  postContactUs,
};
