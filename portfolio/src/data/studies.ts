// Each entry supplies a static page, its listings and the links from Skills.
export const diskSpace = { before: 3.23, after: 26.61, capacity: 62.95 } as const;

const cases = [
  {
    slug: 'windows-troubleshooting',
    title: 'Four Windows faults, no snapshot restores',
    topic: 'Windows 11 · PowerShell',
    skills: ['Windows 11 Pro', 'PowerShell'],
    summary: 'I traced slow sign-in, low disk space and a printing failure to separate causes. I fixed the fourth fault over Remote Desktop.',
    question: 'Could I fix each fault without rolling back the entire machine?',
    setup: 'A script planted one fault at a time on a Windows 11 Pro client. In guided practice, I started with the reported symptom and checked the smallest thing that could explain it. Each repair has a support ticket and an article for the next technician.',
    checks: [
      {
        title: 'Slow sign-in',
        finding: 'A PowerShell process had used far more CPU time than my interactive session. A startup entry explained why it kept launching.',
        result: 'I removed that entry and stopped the process. I checked both lists again. The entry and the busy process were gone.',
      },
      {
        title: 'Full disk',
        finding: `The system drive had just ${diskSpace.before} GB free. I traced the space to one oversized temporary cache file.`,
        result: `I removed the cache file and checked the same volume again. Free space rose to ${diskSpace.after} GB.`,
      },
      {
        title: 'Printing unavailable',
        finding: 'The print queue would not open. PowerShell showed the Print Spooler was stopped and its startup type was Disabled.',
        result: 'I set the startup type to Automatic and started the service. A second check showed Running and Automatic.',
      },
      {
        title: 'Wrong web address',
        finding: 'With consent recorded for the simulated session, I connected over Remote Desktop on the private lab network. A local hosts file entry overrode the website’s normal address.',
        result: 'I removed the override, cleared the DNS cache and repeated the lookup. The name resolved normally. I kept Remote Desktop on the private network because exposing port 3389 would make the sign-in service reachable from the internet.',
      },
    ],
    limit: 'I verified the changed settings, free space, service state and name lookup. I didn’t time a fresh sign-in, print a physical page or test a full browser session.',
    related: { href: '/#ticket-printing', label: 'Read the printing ticket' },
  },
  {
    slug: 'directory-policy',
    title: 'A locked account and a missing policy',
    topic: 'Samba Active Directory',
    skills: ['Samba Active Directory', 'Group Policy'],
    summary: 'Two Windows support tickets needed different evidence. I checked account state on the directory server and policy assignment on the client.',
    question: 'What could I verify on the server, and what did I need to check in Windows?',
    setup: 'I set up a Samba Active Directory lab with fictional staff accounts and a screen-lock policy. I used two controlled incidents to practise distinguishing an access problem from a configuration change.',
    checks: [
      {
        title: 'Account lockout',
        finding: 'Windows reported a locked account. I checked the directory with samba-tool and found the lockout recorded there too. I documented how I would verify the caller using the number on file.',
        result: 'Later checks showed the lockout had cleared and the user could access the workstation. The local sign-in records left open the possibility that Windows had used cached credentials.',
      },
      {
        title: 'Screen-lock policy',
        finding: 'I recorded the working baseline, then disabled the link between the staff organizational unit and its Group Policy Object in a planned test. After a refresh, gpresult no longer listed the policy as applied.',
        result: 'I used the rollback plan to re-enable the link, refreshed user policy and ran gpresult again. The screen-lock policy was back on the applied list. The policy settings stayed the same.',
      },
    ],
    limit: 'The records don’t establish what cleared the lockout or prove a fresh sign-in against the server. The callback was simulated. I verified policy assignment without timing an actual screen lock.',
  },
  {
    slug: 'raid-recovery',
    title: 'Why a RAID mirror can’t undo a deletion',
    topic: 'Linux · RAID 1',
    skills: ['mdadm RAID 1', 'Backup and restore'],
    summary: 'A mirror kept the array active after a disk failed. Recovering a deleted report took a separate copy and a checksum.',
    question: 'What survives a disk failure, and what survives a mistaken deletion?',
    setup: 'I ran two separate drills on a Linux file server. RAID 1 writes the same changes to two disks, including deletions. I needed a different recovery plan for each kind of loss.',
    checks: [
      {
        title: 'One disk failed',
        finding: 'I simulated losing one member of the mirror. The array stayed active in a degraded state. The status changed to [U_], meaning only one of the two disks was available.',
        result: 'I added a blank replacement with mdadm and waited for the rebuild to finish. The array reported [UU], with both members active and no recovery pending.',
      },
      {
        title: 'One report deleted',
        finding: 'Before deleting the working file, I used sha256sum to compare it with a separate local copy outside the mirror. The hashes matched. I deleted the working file and confirmed it was absent.',
        result: 'I restored the report from that copy and calculated its SHA-256 hash again. The original, saved copy and restored report all had the same hash.',
      },
    ],
    limit: 'The rebuild restored redundancy. The separate copy recovered one file on the same system. I didn’t test an offline backup, loss of the whole server or recovery at another location.',
  },
];

export const studies = cases.map((study) => ({
  ...study,
  href: `/work/${study.slug}/`,
  status: 'simulated' as const,
  when: 'Phase 1',
}));

export function evidenceFor(tool: string) {
  return studies.find((study) => study.skills.includes(tool))?.href;
}
