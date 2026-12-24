export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function requireFound(result) {
  if (!result) throw new ApiError(404, 'Item not found.');
  return result;
}
export function pageInfo({ page = 1, limit = 30 }) {
  return { page, limit, skip: (page - 1) * limit };
}
export function textMatch(value) {
  return { $regex: value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
}
