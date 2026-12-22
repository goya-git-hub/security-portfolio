// Each entry supplies a static page, its listings and the links from Skills.
export const diskSpace = { before: 3.23, after: 26.61, capacity: 62.95 } as const;

const cases = [
  {
    slug: 'windows-troubleshooting' as const,
    label: 'Windows faults',
    title: 'Four Windows faults, found and fixed',
    topic: 'Windows 11 · PowerShell',
    summary: 'A slow PC, a nearly full disk, a dead print queue and a wrong web address.',
    change: { before: `${diskSpace.before} GB free`, after: `${diskSpace.after} GB free` },
    setup: 'A script planted one Windows fault at a time. With guidance, I traced each symptom to its cause. Each fix has a ticket and a support article.',
    checks: [
      {
        title: 'Slow after sign-in',
        finding: 'A startup entry repeatedly launched a PowerShell process that consumed excessive CPU time.',
        result: 'I removed the entry, stopped the process and confirmed both were gone.',
      },
      {
        title: 'Full disk',
        finding: `An oversized cache file left only ${diskSpace.before} GB free.`,
        result: `I deleted the file and verified ${diskSpace.after} GB free on the same drive.`,
      },
      {
        title: 'Printing unavailable',
        finding: 'The print queue wouldn’t open. PowerShell showed the Print Spooler was stopped and disabled.',
        result: 'I set the service to Automatic, started it and verified both settings.',
      },
      {
        title: 'Wrong web address',
        finding: 'With consent recorded, I used Remote Desktop to trace a wrong website address to a local hosts file entry.',
        result: 'I removed the override, cleared the DNS cache and verified the address. Remote Desktop (port 3389) stayed on the private lab network.',
      },
    ],
    limit: 'I checked settings, disk space, service state and name resolution. I didn’t time a fresh sign-in, print a physical page or test a full browser session.',
    related: { href: '/#ticket-printing', label: 'Read the printing ticket' },
  },
  {
    slug: 'directory-policy' as const,
    label: 'Account & policy',
    title: 'A locked account and a missing policy',
    topic: 'Samba Active Directory',
    summary: 'I checked the lockout in Samba and the screen-lock policy in Windows.',
    change: { before: 'Policy missing', after: 'Policy assigned' },
    setup: 'I checked the account on the directory server and the applied policies on the Windows client.',
    checks: [
      {
        title: 'Account lockout',
        finding: 'Windows reported a lockout. I confirmed it with samba-tool and documented a simulated callback to the number on file.',
        result: 'A later check showed the lockout had cleared. The user regained access, possibly with cached credentials.',
      },
      {
        title: 'Screen-lock policy',
        finding: 'I recorded the baseline, then disabled the Group Policy link for the staff organizational unit. After a refresh, gpresult no longer listed the policy.',
        result: 'I rolled back the link change and refreshed user policy. The policy reappeared in gpresult with its settings intact.',
      },
    ],
    limit: 'The records don’t show what cleared the lockout or prove a fresh server sign-in. I verified policy assignment without timing the screen lock.',
  },
  {
    slug: 'raid-recovery' as const,
    label: 'RAID recovery',
    title: 'Why a RAID mirror can’t undo a deletion',
    topic: 'Linux · RAID 1',
    summary: 'I rebuilt the mirror and recovered a deleted report from a separate copy.',
    change: { before: 'Report deleted', after: 'Report restored' },
    setup: 'RAID 1 writes changes to both disks, including deletions. I tested a disk failure and a deleted file separately on a Linux file server.',
    checks: [
      {
        title: 'One disk failed',
        finding: 'I simulated a disk failure. The array stayed active, but [U_] showed only one disk was available.',
        result: 'I added a blank replacement with mdadm. The rebuild finished with both disks active [UU] and no recovery pending.',
      },
      {
        title: 'One report deleted',
        finding: 'I used sha256sum to verify a separate local copy outside the mirror, then deleted the working file and confirmed it was gone.',
        result: 'I restored the report from that copy. The original, saved copy and restored file had identical SHA-256 hashes.',
      },
    ],
    limit: 'I recovered one file on the same server. I didn’t test offline backups, total server loss or recovery at another site.',
  },
];

export const studies = cases.map((study) => ({
  ...study,
  href: `/work/${study.slug}/`,
  status: 'simulated' as const,
  when: 'Phase 1',
}));

export function studyLink(slug: string) {
  const study = studies.find((s) => s.slug === slug);
  if (!study) throw new Error('Unknown case study ' + slug);
  return study.href;
}
