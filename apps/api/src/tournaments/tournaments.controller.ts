import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { IsIn, IsNotEmpty, IsObject, IsOptional, IsString } from "class-validator";
import { JwtAuthGuard, requireUserId, type AuthedRequest } from "../auth/jwt-auth.guard";
import { TournamentsService, type TournamentInput } from "./tournaments.service";

class CreateTournamentDto {
  @IsString() @IsNotEmpty() name!: string;
  @IsString() @IsOptional() village?: string;
  @IsString() @IsOptional() season?: string;
  @IsString() @IsOptional() description?: string;
  @IsString() @IsOptional() rulesText?: string;
  @IsString() @IsOptional() eligibilityText?: string;
  @IsString() @IsOptional() startDate?: string;
  @IsString() @IsOptional() endDate?: string;
  @IsString() @IsOptional() playerRegOpenAt?: string;
  @IsString() @IsOptional() playerRegCloseAt?: string;
  @IsString() @IsOptional() teamRegOpenAt?: string;
  @IsString() @IsOptional() teamRegCloseAt?: string;
  @IsString() @IsOptional() rulesProfileId?: string;
  @IsObject() @IsOptional() config?: object;
}

class UpdateTournamentDto {
  @IsString() @IsOptional() name?: string;
  @IsString() @IsOptional() village?: string;
  @IsString() @IsOptional() season?: string;
  @IsString() @IsOptional() description?: string;
  @IsString() @IsOptional() rulesText?: string;
  @IsString() @IsOptional() eligibilityText?: string;
  @IsString() @IsOptional() startDate?: string;
  @IsString() @IsOptional() endDate?: string;
  @IsString() @IsOptional() playerRegOpenAt?: string;
  @IsString() @IsOptional() playerRegCloseAt?: string;
  @IsString() @IsOptional() teamRegOpenAt?: string;
  @IsString() @IsOptional() teamRegCloseAt?: string;
  @IsObject() @IsOptional() config?: object;
}

class StatusDto {
  @IsIn(["draft", "registration", "scheduled", "live", "completed", "archived"]) to!: string;
}

class VenueDto {
  @IsString() @IsNotEmpty() name!: string;
  @IsString() @IsOptional() locality?: string;
}

class AnnounceDto {
  @IsString() @IsNotEmpty() title!: string;
  @IsString() @IsNotEmpty() body!: string;
}

class EditAnnouncementDto {
  @IsString() @IsOptional() title?: string;
  @IsString() @IsOptional() body?: string;
}

@Controller("tournaments")
export class TournamentsController {
  constructor(private readonly svc: TournamentsService) {}

  @Get() // public listing (AUTH-004/PUBLIC-*)
  async list() {
    return { ok: true, data: await this.svc.listPublic() };
  }

  @Get(":id")
  async get(@Param("id") id: string) {
    return { ok: true, data: await this.svc.getPublic(id) };
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  async create(@Req() req: AuthedRequest, @Body() dto: CreateTournamentDto) {
    return { ok: true, data: await this.svc.create(requireUserId(req), dto as TournamentInput) };
  }

  @Patch(":id")
  @UseGuards(JwtAuthGuard)
  async update(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: UpdateTournamentDto) {
    return { ok: true, data: await this.svc.update(requireUserId(req), id, dto) };
  }

  @Post(":id/status")
  @UseGuards(JwtAuthGuard)
  async transition(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: StatusDto) {
    return { ok: true, data: await this.svc.transition(requireUserId(req), id, dto.to) };
  }

  @Post(":id/venues")
  @UseGuards(JwtAuthGuard)
  async addVenue(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: VenueDto) {
    return { ok: true, data: await this.svc.addVenue(requireUserId(req), id, dto.name, dto.locality) };
  }

  @Post(":id/announcements")
  @UseGuards(JwtAuthGuard)
  async announce(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: AnnounceDto) {
    return { ok: true, data: await this.svc.announce(requireUserId(req), id, dto.title, dto.body) };
  }

  @Patch(":id/announcements/:announcementId")
  @UseGuards(JwtAuthGuard)
  async editAnnouncement(@Req() req: AuthedRequest, @Param("id") id: string, @Param("announcementId") announcementId: string, @Body() dto: EditAnnouncementDto) {
    return { ok: true, data: await this.svc.editAnnouncement(requireUserId(req), id, announcementId, dto.title, dto.body) };
  }

  @Delete(":id/announcements/:announcementId")
  @UseGuards(JwtAuthGuard)
  async deleteAnnouncement(@Req() req: AuthedRequest, @Param("id") id: string, @Param("announcementId") announcementId: string) {
    return { ok: true, data: await this.svc.deleteAnnouncement(requireUserId(req), id, announcementId) };
  }
}
