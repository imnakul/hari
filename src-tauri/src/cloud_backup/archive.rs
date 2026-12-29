//! The backup file (L-598): a header, then sealed 1 MiB pieces. Inside is a
//! zstd stream of `path length, path, size, bytes`, ended by a zero length.

use ring::aead::{Aad, LessSafeKey, Nonce, UnboundKey, AES_256_GCM, NONCE_LEN};
use ring::pbkdf2;
use ring::rand::{SecureRandom, SystemRandom};
use std::fs::File;
use std::io::{self, BufReader, BufWriter, Read, Write};
use std::num::NonZeroU32;
use std::path::{Path, PathBuf};

const MAGIC: &[u8; 8] = b"HARIBAK1";
const HEADER: usize = 28;
const PIECE: usize = 1 << 20;
const TAG: usize = 16;
const LEVEL: i32 = 9;
/// OWASP's figure for PBKDF2-HMAC-SHA256.
const ROUNDS: u32 = 600_000;
const MAX_ROUNDS: u32 = 10_000_000;
const MAX_NAME: usize = 1024;
pub const WRONG_PASSWORD: &str = "The password doesn’t match this backup, or the file is damaged";

fn bad(message: &str) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, message.to_string())
}

fn derive(password: &str, header: &[u8; HEADER]) -> io::Result<LessSafeKey> {
    let rounds = u32::from_be_bytes([header[24], header[25], header[26], header[27]]);
    let rounds = NonZeroU32::new(rounds)
        .filter(|rounds| rounds.get() <= MAX_ROUNDS)
        .ok_or_else(|| bad("This is not a Hari backup"))?;
    let mut key = [0u8; 32];
    pbkdf2::derive(
        pbkdf2::PBKDF2_HMAC_SHA256,
        rounds,
        &header[8..24],
        password.as_bytes(),
        &mut key,
    );
    let key = UnboundKey::new(&AES_256_GCM, &key).map_err(|_| bad("Couldn’t make the key"))?;
    Ok(LessSafeKey::new(key))
}

/// Every file has its own salt and so its own key: counting is safe here.
fn nonce(count: u64) -> Nonce {
    let mut bytes = [0u8; NONCE_LEN];
    bytes[4..].copy_from_slice(&count.to_be_bytes());
    Nonce::assume_unique_for_key(bytes)
}

fn aad(header: &[u8; HEADER], last: bool) -> Aad<[u8; HEADER + 1]> {
    let mut bytes = [0u8; HEADER + 1];
    bytes[..HEADER].copy_from_slice(header);
    bytes[HEADER] = u8::from(last);
    Aad::from(bytes)
}

struct Sealer<W: Write> {
    out: W,
    key: LessSafeKey,
    header: [u8; HEADER],
    count: u64,
    piece: Vec<u8>,
}

impl<W: Write> Sealer<W> {
    fn new(mut out: W, password: &str, rounds: u32) -> io::Result<Self> {
        let mut header = [0u8; HEADER];
        header[..8].copy_from_slice(MAGIC);
        SystemRandom::new()
            .fill(&mut header[8..24])
            .map_err(|_| bad("No random numbers available"))?;
        header[24..].copy_from_slice(&rounds.to_be_bytes());
        let key = derive(password, &header)?;
        out.write_all(&header)?;
        Ok(Self {
            out,
            key,
            header,
            count: 0,
            piece: Vec::with_capacity(PIECE + TAG),
        })
    }

    fn seal(&mut self, last: bool) -> io::Result<()> {
        self.key
            .seal_in_place_append_tag(nonce(self.count), aad(&self.header, last), &mut self.piece)
            .map_err(|_| bad("Couldn’t encrypt the backup"))?;
        self.out.write_all(&self.piece)?;
        self.piece.clear();
        self.count += 1;
        Ok(())
    }

    fn finish(mut self) -> io::Result<W> {
        self.seal(true)?;
        self.out.flush()?;
        Ok(self.out)
    }
}

impl<W: Write> Write for Sealer<W> {
    fn write(&mut self, data: &[u8]) -> io::Result<usize> {
        // Sealed only once more data follows, so the last piece is never empty
        // by accident and always carries the "last" mark.
        if self.piece.len() == PIECE && !data.is_empty() {
            self.seal(false)?;
        }
        let take = data.len().min(PIECE - self.piece.len());
        self.piece.extend_from_slice(&data[..take]);
        Ok(take)
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

struct Opener<R: Read> {
    input: R,
    key: LessSafeKey,
    header: [u8; HEADER],
    count: u64,
    next: Vec<u8>,
    plain: Vec<u8>,
    at: usize,
    done: bool,
}

fn read_piece(input: &mut impl Read) -> io::Result<Vec<u8>> {
    let mut piece = Vec::with_capacity(PIECE + TAG);
    input.take((PIECE + TAG) as u64).read_to_end(&mut piece)?;
    Ok(piece)
}

impl<R: Read> Opener<R> {
    fn new(mut input: R, password: &str) -> io::Result<Self> {
        let mut header = [0u8; HEADER];
        input
            .read_exact(&mut header)
            .map_err(|_| bad("This is not a Hari backup"))?;
        if &header[..8] != MAGIC {
            return Err(bad("This is not a Hari backup"));
        }
        let key = derive(password, &header)?;
        let next = read_piece(&mut input)?;
        Ok(Self {
            input,
            key,
            header,
            count: 0,
            next,
            plain: Vec::new(),
            at: 0,
            done: false,
        })
    }
}

impl<R: Read> Read for Opener<R> {
    fn read(&mut self, out: &mut [u8]) -> io::Result<usize> {
        if out.is_empty() {
            return Ok(0);
        }
        while self.at == self.plain.len() {
            if self.done {
                return Ok(0);
            }
            let after = read_piece(&mut self.input)?;
            let mut piece = std::mem::replace(&mut self.next, after);
            let last = self.next.is_empty();
            let size = self
                .key
                .open_in_place(nonce(self.count), aad(&self.header, last), &mut piece)
                .map_err(|_| bad(WRONG_PASSWORD))?
                .len();
            piece.truncate(size);
            self.plain = piece;
            self.at = 0;
            self.count += 1;
            self.done = last;
        }
        let take = out.len().min(self.plain.len() - self.at);
        out[..take].copy_from_slice(&self.plain[self.at..self.at + take]);
        self.at += take;
        Ok(take)
    }
}

pub struct Writer {
    out: zstd::Encoder<'static, Sealer<BufWriter<File>>>,
}

impl Writer {
    pub fn create(path: &Path, password: &str) -> io::Result<Self> {
        Self::with_rounds(path, password, ROUNDS)
    }

    pub(super) fn with_rounds(path: &Path, password: &str, rounds: u32) -> io::Result<Self> {
        let sealer = Sealer::new(BufWriter::new(File::create(path)?), password, rounds)?;
        Ok(Self {
            out: zstd::Encoder::new(sealer, LEVEL)?,
        })
    }

    pub fn add(&mut self, name: &str, size: u64, data: impl Read) -> io::Result<()> {
        let length = u16::try_from(name.len())
            .ok()
            .filter(|length| *length > 0 && usize::from(*length) <= MAX_NAME)
            .ok_or_else(|| bad("A file name is too long to back up"))?;
        self.out.write_all(&length.to_be_bytes())?;
        self.out.write_all(name.as_bytes())?;
        self.out.write_all(&size.to_be_bytes())?;
        if io::copy(&mut data.take(size), &mut self.out)? != size {
            return Err(bad("A file changed while it was being backed up"));
        }
        Ok(())
    }

    pub fn finish(mut self) -> io::Result<()> {
        self.out.write_all(&0u16.to_be_bytes())?;
        let file = self
            .out
            .finish()?
            .finish()?
            .into_inner()
            .map_err(|error| error.into_error())?;
        file.sync_all()
    }
}

/// Reads the whole file, checking every piece. `each` gets every entry and
/// may leave its bytes unread.
pub fn read(
    path: &Path,
    password: &str,
    mut each: impl FnMut(&str, &mut dyn Read) -> io::Result<()>,
) -> io::Result<()> {
    let opener = Opener::new(BufReader::new(File::open(path)?), password)?;
    let mut input = zstd::Decoder::new(opener)?;
    loop {
        let mut length = [0u8; 2];
        input.read_exact(&mut length)?;
        let length = usize::from(u16::from_be_bytes(length));
        if length == 0 {
            break;
        }
        if length > MAX_NAME {
            return Err(bad(WRONG_PASSWORD));
        }
        let mut name = vec![0u8; length];
        input.read_exact(&mut name)?;
        let name = String::from_utf8(name).map_err(|_| bad(WRONG_PASSWORD))?;
        let mut size = [0u8; 8];
        input.read_exact(&mut size)?;
        let mut data = (&mut input).take(u64::from_be_bytes(size));
        each(&name, &mut data)?;
        io::copy(&mut data, &mut io::sink())?;
        if data.limit() != 0 {
            return Err(bad(WRONG_PASSWORD));
        }
    }
    // To the end, so the last piece is checked too.
    if io::copy(&mut input, &mut io::sink())? != 0 {
        return Err(bad(WRONG_PASSWORD));
    }
    Ok(())
}

/// Where an entry goes under `root`; None for a name that could leave it.
pub fn target(root: &Path, name: &str) -> Option<PathBuf> {
    let mut path = root.to_path_buf();
    for part in name.split('/') {
        let unsafe_part = part.is_empty()
            || part == "."
            || part == ".."
            || part.ends_with([' ', '.'])
            || part.contains(['\\', ':', '\0']);
        if unsafe_part {
            return None;
        }
        path.push(part);
    }
    Some(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp() -> PathBuf {
        let dir = std::env::temp_dir().join(format!("hari-archive-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    /// Bytes zstd can't shrink, so the file spans several pieces.
    fn noise(size: usize) -> Vec<u8> {
        let mut data = vec![0u8; size];
        SystemRandom::new().fill(&mut data).unwrap();
        data
    }

    fn write(path: &Path, big: &[u8]) {
        let mut writer = Writer::with_rounds(path, "correct horse", 10).unwrap();
        writer.add("manifest.json", 2, &b"{}"[..]).unwrap();
        writer.add("data/hari.db", big.len() as u64, big).unwrap();
        writer.add("data/empty", 0, &b""[..]).unwrap();
        writer.finish().unwrap();
    }

    fn entries(path: &Path, password: &str) -> io::Result<Vec<(String, Vec<u8>)>> {
        let mut out = Vec::new();
        read(path, password, |name, data| {
            let mut bytes = Vec::new();
            data.read_to_end(&mut bytes)?;
            out.push((name.to_string(), bytes));
            Ok(())
        })?;
        Ok(out)
    }

    #[test]
    fn a_backup_reads_back_the_same() {
        let dir = temp();
        let path = dir.join("a");
        let big = noise(3 * PIECE + 17);
        write(&path, &big);
        let read = entries(&path, "correct horse").unwrap();
        assert_eq!(read.len(), 3);
        assert_eq!(read[1], ("data/hari.db".to_string(), big));
        assert!(read[2].1.is_empty());
        // Leaving bytes unread still checks everything.
        super::read(&path, "correct horse", |_, _| Ok(())).unwrap();
        let raw = std::fs::read(&path).unwrap();
        assert!(!raw.windows(12).any(|part| part == b"data/hari.db"));
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn pieces_that_fill_exactly_read_back() {
        for size in [0, 1, PIECE - 1, PIECE, PIECE + 1, 2 * PIECE] {
            let data = noise(size);
            let mut sealer = Sealer::new(Vec::new(), "p", 10).unwrap();
            sealer.write_all(&data).unwrap();
            let sealed = sealer.finish().unwrap();
            let mut plain = Vec::new();
            Opener::new(&sealed[..], "p")
                .unwrap()
                .read_to_end(&mut plain)
                .unwrap();
            assert_eq!(plain, data);
        }
    }

    #[test]
    fn a_wrong_password_and_a_changed_or_cut_file_are_refused() {
        let dir = temp();
        let path = dir.join("a");
        write(&path, &noise(2 * PIECE));
        let error = entries(&path, "wrong").unwrap_err().to_string();
        assert!(error.contains("password"), "{error}");

        let good = std::fs::read(&path).unwrap();
        // Cut exactly between two pieces: each piece on its own is still valid.
        std::fs::write(&path, &good[..HEADER + PIECE + TAG]).unwrap();
        assert!(entries(&path, "correct horse").is_err());
        let mut changed = good.clone();
        let middle = changed.len() / 2;
        changed[middle] ^= 1;
        std::fs::write(&path, &changed).unwrap();
        assert!(entries(&path, "correct horse").is_err());
        std::fs::write(&path, b"not a backup").unwrap();
        assert!(entries(&path, "correct horse").is_err());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn names_stay_inside_the_folder() {
        let root = Path::new("root");
        assert_eq!(
            target(root, "data/sakhas/a.md"),
            Some(root.join("data").join("sakhas").join("a.md"))
        );
        for name in [
            "",
            "/etc",
            "../x",
            "data/../../x",
            "C:/x",
            "a\\..\\b",
            "a//b",
            "a/.. /b",
        ] {
            assert_eq!(target(root, name), None, "{name}");
        }
    }
}
