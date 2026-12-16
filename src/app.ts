import "dotenv/config";
import cors from "cors";
import type { Request, Response } from "express";
import { global_errorHandler } from "./middleware/response_hanlder.ts";
import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import path from "path";

import { auth_route } from "./module/user/auth_route.ts";
import { user_route } from "./module/user/user_route.ts";
import { house_route } from "./module/house/house_route.ts";
import { location_route } from "./module/location/location_route.ts";
import { category_route } from "./module/category/category_route.ts";
import { favorite_route } from "./module/favorite/favorite_route.ts";
import { comment_route } from "./module/comment/comment_route.ts";
import { booking_route } from "./module/booking/booking_route.ts";
import { payment_route } from "./module/payment/payment_route.ts";
import { notification_route } from "./module/notification/notification_route.ts";
import { blog_route } from "./module/blog/blog_route.ts";
import { contact_route } from "./module/contact/contact_route.ts";
import { dashboard_route } from "./module/dashboard/dashboard_route.ts";
import { admin_route } from "./module/admin/admin_route.ts";

const app = express();
app.set("trust proxy", 1);
const port = process.env.PORT;

//////////////////////security
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }, // Allows frontend to load images
  })
);

app.use(
  cors({
    origin: process.env.FRONTEND_URL?.split(","), // Supports "http://localhost:3000,https://your-prod-site.com"
    credentials: true,
  })
);

app.use(cookieParser());
app.use(express.json());

app.use("/uploads", express.static(path.join(process.cwd(), "src", "uploads")));

app.get("/", (req: Request, res: Response) => {
  res
    .status(200)
    .send(
      `<style>body{background:gray} h1{color:white}</style><h1> house backend: </h1></br><a href=${`${process.env.BASE_URL!}/health`}>health check</a>`
    );
});

app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

// api routes
app.use("/api/auth", auth_route);
app.use("/api/users", user_route);
app.use("/api/houses", house_route);
app.use("/api/locations", location_route);
app.use("/api/categories", category_route);
app.use("/api/favorites", favorite_route);
app.use("/api/comments", comment_route);
app.use("/api/bookings", booking_route);
app.use("/api/payments", payment_route);
app.use("/api/notifications", notification_route);
app.use("/api/blogs", blog_route);
app.use("/api/contact-us", contact_route);
app.use("/api/dashboard", dashboard_route);
app.use("/api/admin", admin_route);

app.use((_req: Request, res: Response) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

app.use(global_errorHandler);
app.listen(port, () => console.log(`server is running on port:${port}`));
