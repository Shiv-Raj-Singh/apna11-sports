import { Module } from "@nestjs/common";
import { UsersController } from "./users.controller";
import { AvatarsController } from "./avatars.controller";
import { AuthModule } from "../auth/auth.module";

@Module({ imports: [AuthModule], controllers: [UsersController, AvatarsController] })
export class UsersModule {}
