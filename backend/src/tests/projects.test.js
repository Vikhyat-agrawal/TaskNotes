import { test } from 'node:test';
import assert from 'node:assert/strict';

test('project joining, roles, task assignment, notes and progress', { skip: !process.env.TEST_MONGODB_URI }, async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test-only-session-secret-with-more-than-32-bytes';
  const { default: mongoose } = await import('mongoose');
  const { default: request } = await import('supertest');
  const { default: app } = await import('../app/app.js');
  const { Project } = await import('../models/project.js');
  await mongoose.connect(process.env.TEST_MONGODB_URI, { dbName: 'tasknote_project_test_' + process.pid + '_' + Date.now(), serverSelectionTimeoutMS: 5000 });
  try {
    await Project.init();
    const http = request(app);
    const root = '/api/v1/projects';
    async function signup(name) {
      const { body } = await http.post('/api/v1/auth/signup').send({ name, email: name + '@example.com', password: 'Passphrase123' }).expect(201);
      return { Authorization: 'Bearer ' + body.accessToken };
    }
    const owner = await signup('owner');
    const teammate = await signup('teammate');
    const third = await signup('third');
    const { body: project } = await http.post(root).set(owner).send({
      name: 'Demo project', description: 'Shared tasks', memberCount: 3, deadline: '2099-03-04'
    }).expect(201);
    const path = root + '/' + project._id;
    const categoryId = project.categories[0]._id;
    assert.equal(project.role, 'admin');
    assert.deepEqual(project.stats, { completed: 0, total: 0, progress: 0 });
    await http.get(path).expect(401);
    await http.get(path).set(teammate).expect(404);
    const { body: joined } = await http.post(root + '/join').set(teammate).send({ code: project.code.toLowerCase() }).expect(200);
    assert.equal(joined.role, 'view');
    assert.equal(joined.code, undefined);
    assert.equal(joined.joinedCount, 2);
    const member = joined.members.find(item => item.name === 'teammate');
    assert.equal(joined.myMemberId, member._id);
    const repeated = await http.post(root + '/join').set(teammate).send({ code: project.code }).expect(200);
    assert.equal(repeated.body.joinedCount, 2);
    await http.post(path + '/tasks').set(teammate).send({ title: 'Forbidden', categoryId }).expect(403);
    await http.patch(path + '/members/' + member._id).set(teammate).send({ role: 'admin' }).expect(403);
    await http.patch(path + '/members/' + member._id).set(owner).send({ role: 'editor' }).expect(200);
    await http.post(path + '/categories').set(teammate).send({ name: 'Forbidden' }).expect(403);
    const created = await http.post(path + '/tasks').set(teammate).send({ title: 'Build UI', categoryId, priority: 'high' }).expect(200);
    const task = created.body.tasks[0];
    const taskPath = path + '/tasks/' + task._id;
    await http.patch(taskPath + '/assignment').set(teammate).send({ assignedTo: member._id }).expect(403);
    const other = await http.post(root).set(third).send({ name: 'Other', description: '', memberCount: 1, deadline: '2099-03-04' }).expect(201);
    await http.patch(taskPath + '/assignment').set(owner).send({ assignedTo: other.body.members[0]._id }).expect(400);
    await http.post(path + '/tasks').set(owner).send({ title: 'Foreign category', categoryId: other.body.categories[0]._id }).expect(404);
    await http.patch(taskPath + '/assignment').set(owner).send({ assignedTo: member._id }).expect(200);
    const note = await http.post(taskPath + '/notes').set(teammate).send({ content: 'First\nSecond' }).expect(201);
    const notePath = taskPath + '/notes/' + note.body._id;
    await http.patch(notePath).set(teammate).send({ title: 'Design note' }).expect(200);
    await http.get(taskPath + '/notes').set(third).expect(404);
    await http.post(path + '/tasks').set(owner).send({ title: 'Unassigned task', categoryId }).expect(200);
    const { body: completed } = await http.patch(taskPath).set(teammate).send({ status: 'completed' }).expect(200);
    assert.equal(completed.stats.progress, 50);
    assert.equal(completed.members.find(item => item._id === member._id).stats.progress, 100);
    assert.equal(completed.tasks[0].priority, 'high');
    assert.equal(completed.tasks[0].noteCount, 1);
    assert.equal(completed.tasks[0].notes, undefined);
    const { body: list } = await http.get(root).set(teammate).expect(200);
    assert.equal(list[0].stats.progress, 50);
    const notes = await http.get(taskPath + '/notes').set(teammate).expect(200);
    assert.equal(notes.body[0].content, 'First\nSecond');
    await http.get('/api/v1/tasks').set(owner).expect(200).expect(response => assert.equal(response.body.total, 0));
    await http.delete(taskPath).set(teammate).expect(403);
    const { body: unassigned } = await http.patch(taskPath + '/assignment').set(owner).send({ assignedTo: null }).expect(200);
    assert.equal(unassigned.stats.progress, 50);
    assert.equal(unassigned.members.find(item => item._id === member._id).stats.total, 0);
    await http.delete(notePath).set(teammate).expect(200);
    await http.patch(path + '/members/' + member._id).set(owner).send({ role: 'admin' }).expect(200);
    await http.delete(taskPath).set(teammate).expect(200);
    await http.patch(path + '/tasks/' + unassigned.tasks[1]._id + '/assignment').set(owner).send({ assignedTo: member._id }).expect(200);
    const removed = await http.delete(path + '/members/' + member._id).set(owner).expect(200);
    assert.equal(removed.body.tasks[0].assignedTo, null);
    await http.get(path).set(teammate).expect(404);
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
