// Node's fs.rename can replace an existing entry (even an empty directory).
// Ask the OS to check and move in the same syscall. No check-then-rename,
// shell-interpolated paths or copy/delete fallback across filesystems.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const POSIX_MOVE = `
import ctypes, errno, os, sys
lib = ctypes.CDLL(None, use_errno=True)
a, b = map(os.fsencode, sys.argv[1:3])
if sys.platform == "linux" and hasattr(lib, "renameat2"):
    result = lib.renameat2(-100, a, -100, b, 1)  # AT_FDCWD, RENAME_NOREPLACE
elif sys.platform == "linux":
    # Some musl releases omit the libc wrapper. Known Linux syscall ABIs
    # for the Alpine image targets; fail closed on an unknown ABI.
    nr = {"x86_64": 316, "i386": 353, "i686": 353, "aarch64": 276, "riscv64": 276}.get(os.uname().machine)
    if nr is None or ctypes.sizeof(ctypes.c_void_p) != (4 if nr == 353 else 8): sys.exit(12)
    result = lib.syscall(nr, -100, a, -100, b, 1)
elif sys.platform == "darwin" and hasattr(lib, "renamex_np"):
    result = lib.renamex_np(a, b, 4)  # RENAME_EXCL
else:
    sys.exit(12)
if result != 0:
    n = ctypes.get_errno()
    if n in (errno.EEXIST, errno.ENOTEMPTY): sys.exit(10)
    if n == errno.ENOENT: sys.exit(11)
    if n in (errno.ENOSYS, errno.ENOTSUP, errno.EOPNOTSUPP): sys.exit(12)
    if n == errno.EXDEV: sys.exit(13)
    print(os.strerror(n), file=sys.stderr)
    sys.exit(1)
`;
const WINDOWS_MOVE = `
$ErrorActionPreference = 'Stop'
$signature = '[DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)] public static extern bool MoveFileEx(string oldName, string newName, int flags);'
Add-Type -Namespace WebObsidian -Name SafeMove -MemberDefinition $signature
# flags=0 forbids both replacement and a cross-volume copy/delete.
if (![WebObsidian.SafeMove]::MoveFileEx($env:WO_MOVE_FROM, $env:WO_MOVE_TO, 0)) {
  $n = [Runtime.InteropServices.Marshal]::GetLastWin32Error()
  if ($n -in 80,183) { exit 10 }
  if ($n -in 2,3) { exit 11 }
  if ($n -eq 17) { exit 13 }
  [Console]::Error.WriteLine("Windows error $n")
  exit 1
}
`;

export function destinationExists(): Error & { status: number; code: string } {
  return Object.assign(new Error('Destination already exists; nothing was overwritten'), { status: 409, code: 'EEXIST' });
}

export async function renameNoReplace(from: string, to: string): Promise<void> {
  try {
    if (process.platform === 'win32') {
      await exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', WINDOWS_MOVE], {
        windowsHide: true, env: { ...process.env, WO_MOVE_FROM: from, WO_MOVE_TO: to },
      });
    } else {
      await exec('python3', ['-I', '-S', '-c', POSIX_MOVE, from, to]);
    }
  } catch (e: any) {
    if (e.code === 10) throw destinationExists();
    if (e.code === 11) throw Object.assign(new Error('Source no longer exists'), { status: 404, code: 'ENOENT' });
    if (e.code === 13) throw Object.assign(new Error('Moving across filesystems is not supported'), { status: 400 });
    if (e.code === 12 || e.code === 'ENOENT') {
      throw Object.assign(new Error('Safe move unavailable. Linux/macOS require Python 3 and filesystem support for exclusive rename; Windows requires PowerShell.'), { status: 503 });
    }
    // Child-process errors include the full command; show only its diagnostic.
    throw new Error(`Safe move failed: ${String(e.stderr || e.code || 'filesystem error').trim()}`);
  }
}
