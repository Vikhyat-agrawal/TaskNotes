import { z } from 'zod';
export const id = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid ID');
const short = z.string().trim().min(1).max(120);
const description = z.string().trim().max(10000);
const url = z.url({ protocol: /^https?$/ }).max(2048);
const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const password = z.string().min(8).refine(value => Buffer.byteLength(value) <= 72, 'Use at most 72 UTF-8 bytes');
export const signup = z.object({ name: short, email, password });
export const login = signup.pick({ email: true, password: true });
export const profile = z.object({ name: short.optional(), avatar: z.union([z.literal(''), url]).optional() });
export const category = z.object({ name: short, description: description.default(''), color: z.string().regex(/^#[a-f0-9]{6}$/i).default('#6557e8'), icon: z.enum(['folder','book','briefcase','heart','target','code','star','sprout','coffee','sparkles','palette','home']).default('folder'), showProgress: z.boolean().default(true) });
export const statuses = ['todo', 'progress', 'completed'];
export const priorities = ['high', 'medium', 'low'];
const date = z.iso.datetime({ offset: true });
export const task = z.object({
  categoryId: id, title: short, description: description.default(''), status: z.enum(statuses).default('todo'),
  priority: z.enum(priorities).default('medium'), dueDate: date.nullable().default(null),
  tags: z.array(short).max(20).default([]), attachments: z.array(z.object({ name: short, url })).max(20).default([]),
  position: z.number().int().nonnegative().default(0)
});
export const note = z.object({ title: z.string().trim().max(120).default(''), content: z.string().max(50000).default('') });
export const paging = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1), limit: z.coerce.number().int().min(1).max(100).default(30),
  q: z.string().trim().max(120).default('')
});
export const taskQuery = paging.extend({
  categoryId: id.optional(), status: z.enum(statuses).optional(), priority: z.enum(priorities).optional(),
  from: date.optional(), to: date.optional(), sort: z.enum(['newest','oldest','due','position']).default('newest')
});
export const dates = z.object({ from: date.optional(), to: date.optional() });
