'use strict';

const { MemoryCollection, createMemoryStore, matches } = require('../../../src/store/memoryStore');
const { createStore, DuplicateKeyError } = require('../../../src/store');

describe('matches', () => {
  it('matches scalars by equality and arrays by membership', () => {
    const record = { status: 'todo', members: ['a', 'b'] };
    expect(matches(record, {})).toBe(true);
    expect(matches(record, { status: 'todo', members: 'b' })).toBe(true);
    expect(matches(record, { status: 'done' })).toBe(false);
    expect(matches(record, { members: 'c' })).toBe(false);
  });
});

describe('MemoryCollection', () => {
  let collection;

  beforeEach(() => {
    collection = new MemoryCollection({ unique: ['email'] });
  });

  it('inserts records and assigns an id', async () => {
    const record = await collection.insert({ email: 'a@x.com' });
    expect(record.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(await collection.findById(record.id)).toEqual(record);
  });

  it('keeps a caller-supplied id and rejects duplicate ids', async () => {
    await collection.insert({ id: 'fixed', email: 'a@x.com' });
    await expect(collection.insert({ id: 'fixed', email: 'b@x.com' })).rejects.toThrow(DuplicateKeyError);
  });

  it('enforces unique fields on insert and update', async () => {
    await collection.insert({ email: 'a@x.com' });
    const other = await collection.insert({ email: 'b@x.com' });
    await expect(collection.insert({ email: 'a@x.com' })).rejects.toMatchObject({ field: 'email' });
    await expect(collection.update(other.id, { email: 'a@x.com' })).rejects.toThrow(DuplicateKeyError);
    // Updating a record without changing its unique value is fine.
    await expect(collection.update(other.id, { email: 'b@x.com' })).resolves.toMatchObject({ email: 'b@x.com' });
  });

  it('returns clones so stored data cannot be mutated externally', async () => {
    const record = await collection.insert({ email: 'a@x.com', tags: ['x'] });
    record.tags.push('mutated');
    const fetched = await collection.findById(record.id);
    expect(fetched.tags).toEqual(['x']);
  });

  it('finds, counts and finds one by filter in insertion order', async () => {
    await collection.insert({ email: '1@x.com', group: 'a' });
    await collection.insert({ email: '2@x.com', group: 'b' });
    await collection.insert({ email: '3@x.com', group: 'a' });

    const groupA = await collection.find({ group: 'a' });
    expect(groupA.map((r) => r.email)).toEqual(['1@x.com', '3@x.com']);
    expect(await collection.count({ group: 'a' })).toBe(2);
    expect(await collection.count()).toBe(3);
    expect((await collection.findOne({ group: 'b' })).email).toBe('2@x.com');
    expect(await collection.findOne({ group: 'z' })).toBeNull();
  });

  it('updates by shallow merge and never changes the id', async () => {
    const record = await collection.insert({ email: 'a@x.com', name: 'A' });
    const updated = await collection.update(record.id, { name: 'B', id: 'hijack' });
    expect(updated).toEqual({ id: record.id, email: 'a@x.com', name: 'B' });
    expect(await collection.update('missing', { name: 'C' })).toBeNull();
  });

  it('deletes single records and records matching a filter', async () => {
    const a = await collection.insert({ email: 'a@x.com', group: 'g' });
    await collection.insert({ email: 'b@x.com', group: 'g' });
    await collection.insert({ email: 'c@x.com', group: 'h' });

    expect(await collection.delete(a.id)).toBe(true);
    expect(await collection.delete(a.id)).toBe(false);
    expect(await collection.deleteMany({ group: 'g' })).toBe(1);
    expect(await collection.count()).toBe(1);
  });
});

describe('createMemoryStore / createStore', () => {
  it('exposes the four collections and lifecycle hooks', async () => {
    const store = createMemoryStore();
    expect(Object.keys(store)).toEqual(expect.arrayContaining(['users', 'projects', 'tasks', 'comments']));
    await expect(store.isReady()).resolves.toBe(true);

    await store.users.insert({ email: 'a@x.com' });
    await store.close();
    expect(await store.users.count()).toBe(0);
  });

  it('createStore builds a memory store by default and rejects unknown types', () => {
    expect(createStore().users).toBeInstanceOf(MemoryCollection);
    expect(() => createStore('postgres')).toThrow(/Unsupported store type/);
  });
});
