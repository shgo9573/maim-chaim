import assert from 'node:assert/strict';
import test from 'node:test';
import { runSingleFlight } from '../../src/utils/readerLinkRequest';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('coalesces repeated opens for the same link while async resolution is pending', async () => {
  const pending = new Map<string, Promise<string>>();
  const gate = deferred<string>();
  let calls = 0;
  const operation = () => {
    calls += 1;
    return gate.promise;
  };

  const first = runSingleFlight(pending, 'foreground:book://בראשית#פרק א', operation);
  assert.equal(calls, 1, 'the first operation starts in the initiating event turn');
  const second = runSingleFlight(pending, 'foreground:book://בראשית#פרק א', operation);
  assert.strictEqual(second, first);
  gate.resolve('opened');
  assert.equal(await first, 'opened');
  assert.equal(calls, 1);
  assert.equal(pending.size, 0);
});

test('keeps foreground and background opens independent', async () => {
  const pending = new Map<string, Promise<number>>();
  const foreground = deferred<number>();
  const background = deferred<number>();
  const first = runSingleFlight(pending, 'foreground:link', () => foreground.promise);
  const second = runSingleFlight(pending, 'background:link', () => background.promise);
  assert.notStrictEqual(first, second);
  assert.equal(pending.size, 2);
  foreground.resolve(1);
  background.resolve(2);
  assert.deepEqual(await Promise.all([first, second]), [1, 2]);
  assert.equal(pending.size, 0);
});

test('releases a failed request so the user can retry', async () => {
  const pending = new Map<string, Promise<string>>();
  let calls = 0;
  await assert.rejects(runSingleFlight(pending, 'link', async () => {
    calls += 1;
    throw new Error('TOC unavailable');
  }), /TOC unavailable/);
  assert.equal(pending.size, 0);

  const retry = runSingleFlight(pending, 'link', async () => {
    calls += 1;
    return 'retry succeeded';
  });
  assert.equal(await retry, 'retry succeeded');
  assert.equal(calls, 2);
});

test('runs a synchronous side effect before returning to preserve browser user activation', async () => {
  const pending = new Map<string, Promise<boolean>>();
  let popupAttempted = false;
  const result = runSingleFlight(pending, 'external:https://example.com', async () => {
    popupAttempted = true;
    return true;
  });
  assert.equal(popupAttempted, true);
  assert.equal(await result, true);
});

test('converts a synchronous exception into a rejected promise and releases the key', async () => {
  const pending = new Map<string, Promise<string>>();
  const result = runSingleFlight(pending, 'sync-error', () => {
    throw new Error('synchronous failure');
  });
  await assert.rejects(result, /synchronous failure/);
  assert.equal(pending.size, 0);
});
