const Tenant = require('../../../models/tenantModel');

const mapInstitutionTypeToTenantType = (institutionType) => {
  const upper = String(institutionType || '').trim().toUpperCase();
  if (upper === 'UNIVERSITY') return 'university';
  if (upper === 'COLLEGE') return 'college';
  return 'organization';
};

/**
 * Reconciles a legacy Tenant document with an Institution record so Tenant Documents
 * and Custom Fields remain reliably linked by institutionId + slug.
 */
const syncTenantForInstitution = async (institution) => {
  if (!institution || !institution._id || !institution.slug) {
    return null;
  }

  try {
    const mappedStatus = institution.status === 'ACTIVE' ? 'active' : 'suspended';
    const mappedType = mapInstitutionTypeToTenantType(institution.institutionType);

    let tenant = await Tenant.findOne({
      $or: [{ institutionId: institution._id }, { slug: institution.slug }]
    });

    if (tenant) {
      let dirty = false;
      if (!tenant.institutionId || String(tenant.institutionId) !== String(institution._id)) {
        tenant.institutionId = institution._id;
        dirty = true;
      }
      if (institution.name && tenant.name !== institution.name) {
        tenant.name = institution.name;
        dirty = true;
      }
      if (tenant.status !== mappedStatus) {
        tenant.status = mappedStatus;
        dirty = true;
      }
      if (institution.officialEmail && tenant.email !== institution.officialEmail) {
        tenant.email = institution.officialEmail;
        dirty = true;
      }
      if (institution.website !== undefined && tenant.website !== institution.website) {
        tenant.website = institution.website || '';
        dirty = true;
      }
      if (institution.contactPersonName !== undefined && tenant.contactPersonName !== institution.contactPersonName) {
        tenant.contactPersonName = institution.contactPersonName || '';
        dirty = true;
      }
      if (institution.contactEmail !== undefined && tenant.contactPersonEmail !== institution.contactEmail) {
        tenant.contactPersonEmail = institution.contactEmail || '';
        dirty = true;
      }
      if (institution.contactPhone !== undefined && tenant.contactPersonPhone !== institution.contactPhone) {
        tenant.contactPersonPhone = institution.contactPhone || '';
        dirty = true;
      }
      if (institution.address !== undefined && tenant.address !== institution.address) {
        tenant.address = institution.address || '';
        dirty = true;
      }
      if (dirty && typeof tenant.save === 'function') {
        await tenant.save();
      }
      return tenant;
    }

    tenant = await Tenant.create({
      institutionId: institution._id,
      name: institution.name,
      slug: institution.slug,
      tenantType: mappedType,
      status: mappedStatus,
      email: institution.officialEmail || '',
      website: institution.website || '',
      contactPersonName: institution.contactPersonName || '',
      contactPersonEmail: institution.contactEmail || '',
      contactPersonPhone: institution.contactPhone || '',
      address: institution.address || ''
    });

    return tenant;
  } catch (err) {
    if (err && err.code === 11000) {
      return Tenant.findOne({ slug: institution.slug }).catch(() => null);
    }
    return null;
  }
};

module.exports = {
  mapInstitutionTypeToTenantType,
  syncTenantForInstitution
};
