import { AppError } from '../middleware/errorHandler.js';
import { defaultOrganizationRepository } from '../repositories/organizationRepository.js';
import { defaultUserRepository } from '../repositories/userRepository.js';

export function toOrganizationDto(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    contactEmail: row.contact_email,
    phone: row.phone || null,
    website: row.website || null,
    registrationNumber: row.registration_number || null,
    verificationDocUrl: row.verification_doc_url || null,
    city: row.city,
    areaLabel: row.area_label || null,
    verificationStatus: row.verification_status,
    verifiedAt: row.verified_at || null,
    createdBy: row.created_by,
    ownerName: row.owner_name || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createOrganizationService({
  orgRepo = defaultOrganizationRepository,
  userRepo = defaultUserRepository,
} = {}) {
  async function assertOrgAdmin(orgId, currentUser) {
    if (currentUser.role === 'ADMIN') return;
    const member = await orgRepo.getMemberRole(orgId, currentUser.id);
    if (!member || member.status !== 'ACTIVE' || !['OWNER', 'ADMIN'].includes(member.member_role)) {
      throw new AppError(403, 'Only organization owners/admins or platform admins can manage this organization');
    }
  }

  return {
    async createOrganization(payload, currentUser) {
      const created = await orgRepo.create({
        ...payload,
        createdBy: currentUser.id,
      });
      return toOrganizationDto(created);
    },

    async listOrganizations(filters) {
      const res = await orgRepo.findMany(filters);
      return {
        items: res.items.map(toOrganizationDto),
        pagination: res.pagination,
      };
    },

    async getById(id) {
      const org = await orgRepo.findById(id);
      if (!org) {
        throw new AppError(404, 'Organization not found');
      }
      return toOrganizationDto(org);
    },

    async updateOrganization(id, payload, currentUser) {
      const existing = await orgRepo.findById(id);
      if (!existing) {
        throw new AppError(404, 'Organization not found');
      }
      await assertOrgAdmin(id, currentUser);
      const updated = await orgRepo.update(id, payload);
      return toOrganizationDto(updated);
    },

    async listMembers(id, currentUser) {
      const existing = await orgRepo.findById(id);
      if (!existing) {
        throw new AppError(404, 'Organization not found');
      }
      const member = await orgRepo.getMemberRole(id, currentUser.id);
      if (currentUser.role !== 'ADMIN' && (!member || member.status !== 'ACTIVE')) {
        throw new AppError(403, 'Only active members or admins can view organization roster');
      }
      const rows = await orgRepo.listMembers(id);
      return rows.map((m) => ({
        id: m.id,
        userId: m.user_id,
        fullName: m.full_name,
        city: m.city || null,
        memberRole: m.member_role,
        status: m.status,
        joinedAt: m.joined_at,
      }));
    },

    async addMember(id, { userId, memberRole }, currentUser) {
      const existing = await orgRepo.findById(id);
      if (!existing) {
        throw new AppError(404, 'Organization not found');
      }
      await assertOrgAdmin(id, currentUser);
      const user = await userRepo.findById(userId);
      if (!user) {
        throw new AppError(404, 'User not found');
      }
      const rows = await orgRepo.upsertMember({
        organizationId: id,
        userId,
        memberRole,
        invitedBy: currentUser.id,
      });
      return rows.map((m) => ({
        id: m.id,
        userId: m.user_id,
        fullName: m.full_name,
        memberRole: m.member_role,
        status: m.status,
      }));
    },

    async updateMember(id, targetUserId, payload, currentUser) {
      const existing = await orgRepo.findById(id);
      if (!existing) {
        throw new AppError(404, 'Organization not found');
      }
      await assertOrgAdmin(id, currentUser);
      const rows = await orgRepo.updateMember({
        organizationId: id,
        userId: targetUserId,
        memberRole: payload.memberRole,
        status: payload.status,
      });
      if (!rows) {
        throw new AppError(404, 'Organization member not found');
      }
      return rows.map((m) => ({
        id: m.id,
        userId: m.user_id,
        fullName: m.full_name,
        memberRole: m.member_role,
        status: m.status,
      }));
    },
  };
}

export const defaultOrganizationService = createOrganizationService();
