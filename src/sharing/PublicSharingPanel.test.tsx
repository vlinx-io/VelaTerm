import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("../ipc/transport", () => ({invoke:vi.fn()}));
vi.mock("../ipc/info", () => ({copyText:vi.fn().mockResolvedValue(undefined)}));
vi.mock("../platform", () => ({platform:{opener:{openExternal:vi.fn().mockResolvedValue(undefined)}}}));
import { copyText } from "../ipc/info";
import { invoke } from "../ipc/transport";
import { platform } from "../platform";
import { setLang } from "../i18n";
import { saveServerRegion, SERVER_REGION_KEY } from "../ipc/serverRegion";
import { PublicSharingPanel } from "../layout/TitleBar/PublicSharingPanel";
let linked=false;
let offline=false;
beforeEach(() => {
  vi.clearAllMocks(); setLang("en"); localStorage.removeItem(SERVER_REGION_KEY); saveServerRegion("global"); linked=false; offline=false;
  vi.mocked(invoke).mockImplementation(async (cmd, args) => {
    if(cmd==='public_account_status')return {linked,offline:linked&&offline,account:linked&&!offline?{id:'account',displayName:'Signed-in user'}:undefined} as never;
    if(cmd==='public_remote_options')return {options:{scopes:['project']},projects:[],sessions:[]} as never;
    if(cmd==='public_account_remote_devices')return [] as never;
    if(cmd==='public_account_link')return {url:'https://velaterm.com/account/device?code=fixture',publicKey:'fixture-public-key'} as never;
    if(cmd==='public_account_poll'){linked=true;return {linked:true} as never;}
    if(cmd==='public_account_logout'){linked=false;offline=false;return undefined as never;}
    if(cmd==='public_account_redeem_code'){
      const code=(args as {code?:string}|undefined)?.code;
      if(code==='BAD-CODE')throw new Error('account_auth_code_invalid');
      if(code==='LIMIT-CODE')throw new Error('account_auth_code_rate_limited');
      linked=true;
      return {linked:true,deviceId:'dev-2',account:{id:'account',displayName:'Signed-in user'}} as never;
    }
    if(cmd==='public_account_auth_code_create'){
      return {
        id:'code-1',
        code:'K7M9-P2Q4-R8T3',
        expiresAt:new Date(Date.now()+300_000).toISOString(),
        expiresInSec:300,
      } as never;
    }
    if(cmd==='public_account_auth_code_revoke')return null as never;
    throw Error(`Unexpected command: ${cmd}`);
  });
});
afterEach(cleanup);
it('automatically completes approved browser login and displays the account identity', async () => {
  render(<PublicSharingPanel/>);
  await waitFor(()=>expect(invoke).toHaveBeenCalledWith('public_account_status'));
  fireEvent.click(screen.getByRole('button',{name:'Sign in to VelaTerm'}));
  await screen.findByText('Signed-in user');
  expect(platform.opener.openExternal).toHaveBeenCalledWith('https://velaterm.com/account/device?code=fixture');
  expect(invoke).toHaveBeenCalledWith('public_account_poll');
});
it('clears the account and sharing controls after logout succeeds', async () => {
  linked=true;render(<PublicSharingPanel/>);
  await screen.findByText('Signed-in user');
  fireEvent.click(screen.getByRole('button',{name:'Sign out'}));
  await screen.findByRole('button',{name:'Sign in to VelaTerm'});
  expect(invoke).toHaveBeenCalledWith('public_account_logout');
  expect(screen.queryByText('Signed-in user')).toBeNull();
});
it('loads host sharing controls for a signed-in account', async () => {
  linked=true;render(<PublicSharingPanel/>);
  await screen.findByRole('radio',{name:'Project'});
  expect(screen.getByRole('button',{name:'Start sharing'})).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});
it('reports a settings load failure and restores the controls after retry', async () => {
  linked=true;
  const original=vi.mocked(invoke).getMockImplementation()!;
  let fail=true;
  vi.mocked(invoke).mockImplementation(async (cmd,args) => {
    if(cmd==='public_remote_options' && fail)throw Error('Unknown command: public_remote_options');
    return original(cmd,args);
  });
  render(<PublicSharingPanel/>);
  expect((await screen.findByRole('alert')).textContent).toContain('Unable to load sharing settings. Please try again.');
  expect(screen.getByText('Signed-in user')).toBeTruthy();
  fail=false;
  fireEvent.click(screen.getByRole('button',{name:'Retry'}));
  await screen.findByRole('radio',{name:'Project'});
  await waitFor(()=>expect(screen.queryByRole('alert')).toBeNull());
});
it('signs in with an authorization code and maps invalid or rate-limited errors cleanly', async () => {
  const events: string[] = [];
  const onChanged = () => events.push('changed');
  window.addEventListener('public-account-changed', onChanged);
  try {
    render(<PublicSharingPanel/>);
    const input = await screen.findByPlaceholderText('XXXX-XXXX-XXXX');
    const submit = screen.getByRole('button', { name: 'Sign in with code' });
    expect((submit as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(input, { target: { value: 'BAD-CODE' } });
    fireEvent.click(submit);
    expect((await screen.findByRole('alert')).textContent).toContain('invalid or expired');

    fireEvent.change(input, { target: { value: 'LIMIT-CODE' } });
    fireEvent.click(submit);
    expect((await screen.findByRole('alert')).textContent).toContain('Too many attempts');

    fireEvent.change(input, { target: { value: 'K7M9-P2Q4-R8T3' } });
    fireEvent.click(submit);
    await screen.findByText('Signed-in user');
    expect(invoke).toHaveBeenCalledWith('public_account_redeem_code', { code: 'K7M9-P2Q4-R8T3' });
    expect(events).toEqual(['changed']);
  } finally {
    window.removeEventListener('public-account-changed', onChanged);
  }
});
it('generates, copies, revokes, and clears an authorization code on logout', async () => {
  linked=true;
  render(<PublicSharingPanel/>);
  await screen.findByText('Signed-in user');

  fireEvent.click(screen.getByRole('button', { name: 'Generate authorization code' }));
  await screen.findByText('K7M9-P2Q4-R8T3');
  expect(screen.getByText(/Expires in \d{2}:\d{2}/)).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Copy code' }));
  await screen.findByRole('button', { name: 'Copied' });
  expect(copyText).toHaveBeenCalledWith('K7M9-P2Q4-R8T3');

  fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
  await waitFor(() => expect(screen.queryByText('K7M9-P2Q4-R8T3')).toBeNull());
  expect(invoke).toHaveBeenCalledWith('public_account_auth_code_revoke', { id: 'code-1' });

  // Regenerate and verify Sign out clears the generated code.
  fireEvent.click(screen.getByRole('button', { name: 'Generate authorization code' }));
  await screen.findByText('K7M9-P2Q4-R8T3');
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  await screen.findByRole('button', { name: 'Sign in to VelaTerm' });
  expect(screen.queryByText('K7M9-P2Q4-R8T3')).toBeNull();
});
it('uses velaterm.cn account links when Mainland China region is selected', async () => {
  saveServerRegion('cn');
  linked=true;
  render(<PublicSharingPanel/>);
  await screen.findByText('Signed-in user');
  const accountLink = screen.getByRole('link', { name: 'Account' }) as HTMLAnchorElement;
  expect(accountLink.href).toBe('https://velaterm.cn/account');
});
it('shows offline recovery controls and allows local sign-out when account service is unreachable', async () => {
  saveServerRegion('cn');
  linked=true;
  offline=true;
  render(<PublicSharingPanel/>);
  await screen.findByText('Account service unreachable');
  expect(screen.getByText(/velaterm\.cn/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Sign out on this device' }));
  await screen.findByRole('button', { name: 'Sign in to VelaTerm' });
  expect(invoke).toHaveBeenCalledWith('public_account_logout', { localOnly: true });
});
