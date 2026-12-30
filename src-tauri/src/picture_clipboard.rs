//! Fork (Hari, L-605): puts a picture on the Windows clipboard without the web
//! page. The page may write to the clipboard only while its window is in front,
//! so a copy failed ("Document is not focused") when the user had already moved
//! on to the app to paste into.
//!
//! The picture is made ready first and the clipboard opened last: while it is
//! open, no other app can copy.

/// Puts this picture (the bytes of its file) on the clipboard. False when it
/// isn't one this can read, or on another system: the page then copies it.
#[tauri::command]
pub async fn clipboard_set_picture(request: tauri::ipc::Request<'_>) -> Result<bool, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Ok(false);
    };
    let bytes = bytes.clone();
    tauri::async_runtime::spawn_blocking(move || set_picture(bytes))
        .await
        .map_err(|error| error.to_string())?
}

#[cfg(not(windows))]
fn set_picture(_bytes: Vec<u8>) -> Result<bool, String> {
    Ok(false)
}

#[cfg(windows)]
fn set_picture(bytes: Vec<u8>) -> Result<bool, String> {
    let Some(ready) = windows::prepare(bytes) else {
        return Ok(false);
    };
    windows::write(&ready).map(|()| true)
}

#[cfg(windows)]
mod windows {
    use std::io::Cursor;
    use std::time::Duration;

    use image::codecs::png::PngEncoder;
    use image::metadata::Orientation;
    use image::{DynamicImage, ImageDecoder, ImageFormat, ImageReader, Limits};

    /// A picture that needs more than this to open is left to the page.
    const MEMORY: u64 = 256 * 1024 * 1024;
    /// Another app holds the clipboard for a moment at most; about 1 s in all.
    const TRIES: u32 = 20;
    const WAIT: Duration = Duration::from_millis(50);
    const CF_DIBV5: u32 = 17;
    const DIB_HEADER: u32 = 124;

    /// The two forms apps paste from.
    pub(super) struct Ready {
        pub png: Vec<u8>,
        pub dib: Vec<u8>,
    }

    /// The picture turned the way it was taken. None when it can't be read.
    pub(super) fn prepare(bytes: Vec<u8>) -> Option<Ready> {
        let mut reader = ImageReader::new(Cursor::new(&bytes))
            .with_guessed_format()
            .ok()?;
        let is_png = reader.format() == Some(ImageFormat::Png);
        let mut limits = Limits::default();
        limits.max_alloc = Some(MEMORY);
        reader.limits(limits);
        let mut decoder = reader.into_decoder().ok()?;
        let turn = decoder.orientation().ok()?;
        let mut picture = DynamicImage::from_decoder(decoder).ok()?;
        picture.apply_orientation(turn);
        let dib = dib(&picture)?;
        let png = if is_png && turn == Orientation::NoTransforms {
            bytes
        } else {
            let mut out = Vec::new();
            picture.write_with_encoder(PngEncoder::new(&mut out)).ok()?;
            out
        };
        Some(Ready { png, dib })
    }

    /// A CF_DIBV5 block: its header, then the rows from the bottom up (Word
    /// can't paste them top down) as blue, green, red, alpha.
    fn dib(picture: &DynamicImage) -> Option<Vec<u8>> {
        let rgba = picture.to_rgba8();
        let (width, height) = rgba.dimensions();
        if width == 0 || height == 0 {
            return None;
        }
        let size = u32::try_from(rgba.as_raw().len()).ok()?;
        let mut out = Vec::with_capacity(DIB_HEADER as usize + rgba.as_raw().len());
        out.extend(DIB_HEADER.to_le_bytes());
        out.extend(i32::try_from(width).ok()?.to_le_bytes());
        out.extend(i32::try_from(height).ok()?.to_le_bytes());
        out.extend(1u16.to_le_bytes()); // planes
        out.extend(32u16.to_le_bytes()); // bits per pixel
        out.extend(3u32.to_le_bytes()); // BI_BITFIELDS
        out.extend(size.to_le_bytes());
        out.extend([0; 16]); // resolution, palette
        for mask in [0x00ff_0000u32, 0x0000_ff00, 0x0000_00ff, 0xff00_0000] {
            out.extend(mask.to_le_bytes());
        }
        out.extend(0x7352_4742u32.to_le_bytes()); // LCS_sRGB
        out.extend([0; 48]); // endpoints, gamma: unused with sRGB
        out.extend(4u32.to_le_bytes()); // LCS_GM_IMAGES
        out.extend([0; 12]); // profile, reserved
        for row in rgba.as_raw().chunks_exact(width as usize * 4).rev() {
            for pixel in row.chunks_exact(4) {
                out.extend([pixel[2], pixel[1], pixel[0], pixel[3]]);
            }
        }
        Some(out)
    }

    pub(super) fn write(ready: &Ready) -> Result<(), String> {
        let failed = |error| format!("Windows didn't take the picture: {error}");
        let png = clipboard_win::register_format("PNG")
            .ok_or("Windows didn't take the picture. Try again.")?;
        let _open = open()?;
        clipboard_win::raw::empty().map_err(failed)?;
        // PNG first: an app takes the first form it knows.
        clipboard_win::raw::set_without_clear(png.get(), &ready.png).map_err(failed)?;
        clipboard_win::raw::set_without_clear(CF_DIBV5, &ready.dib).map_err(failed)
    }

    fn open() -> Result<clipboard_win::Clipboard, String> {
        for _ in 1..TRIES {
            if let Ok(open) = clipboard_win::Clipboard::new() {
                return Ok(open);
            }
            std::thread::sleep(WAIT);
        }
        clipboard_win::Clipboard::new()
            .map_err(|_| "Another app is using the clipboard. Try again.".into())
    }

    #[cfg(test)]
    mod tests {
        use super::*;
        use image::{Rgba, RgbaImage};

        fn number(dib: &[u8], at: usize) -> u32 {
            u32::from_le_bytes(dib[at..at + 4].try_into().unwrap())
        }

        fn png_of(picture: &RgbaImage) -> Vec<u8> {
            let mut out = Vec::new();
            picture
                .write_with_encoder(PngEncoder::new(&mut out))
                .unwrap();
            out
        }

        /// A red and blue JPEG, 32 wide and 16 tall, tagged as a phone tags a
        /// photo held upright (orientation 6: turn right to see it).
        fn sideways_photo() -> Vec<u8> {
            let picture = image::RgbImage::from_fn(32, 16, |x, _| {
                image::Rgb(if x < 16 { [255, 0, 0] } else { [0, 0, 255] })
            });
            let mut plain = Cursor::new(Vec::new());
            picture.write_to(&mut plain, ImageFormat::Jpeg).unwrap();
            let plain = plain.into_inner();
            let mut exif = b"Exif\0\0MM\0\x2a\0\0\0\x08\0\x01".to_vec();
            exif.extend(b"\x01\x12\0\x03\0\0\0\x01\0\x06\0\0\0\0\0\0");
            let mut out = plain[..2].to_vec();
            out.extend([0xff, 0xe1]);
            out.extend((exif.len() as u16 + 2).to_be_bytes());
            out.extend(exif);
            out.extend(&plain[2..]);
            out
        }

        #[test]
        fn a_png_goes_as_it_is_with_its_rows_bottom_up() {
            let mut picture = RgbaImage::new(1, 2);
            picture.put_pixel(0, 0, Rgba([10, 20, 30, 255]));
            picture.put_pixel(0, 1, Rgba([40, 50, 60, 128]));
            let png = png_of(&picture);
            let ready = prepare(png.clone()).unwrap();
            assert_eq!(ready.png, png);
            assert_eq!(number(&ready.dib, 0), 124);
            assert_eq!((number(&ready.dib, 4), number(&ready.dib, 8)), (1, 2));
            assert_eq!(number(&ready.dib, 20), 8);
            assert_eq!(number(&ready.dib, 56), 0x7352_4742);
            assert_eq!(ready.dib[124..], [60, 50, 40, 128, 30, 20, 10, 255]);
        }

        #[test]
        fn a_phone_photo_is_turned_upright_and_becomes_a_png() {
            let ready = prepare(sideways_photo()).unwrap();
            assert_eq!((number(&ready.dib, 4), number(&ready.dib, 8)), (16, 32));
            let png = image::load_from_memory_with_format(&ready.png, ImageFormat::Png)
                .unwrap()
                .to_rgb8();
            assert_eq!(png.dimensions(), (16, 32));
            let (top, bottom) = (png.get_pixel(8, 4).0, png.get_pixel(8, 28).0);
            assert!(top[0] > 200 && top[2] < 60, "red on top: {top:?}");
            assert!(bottom[2] > 200 && bottom[0] < 60, "blue below: {bottom:?}");
        }

        #[test]
        fn what_it_cannot_read_is_left_to_the_page() {
            assert!(prepare(b"<svg></svg>".to_vec()).is_none());
            assert!(prepare(Vec::new()).is_none());
        }

        /// Replaces what the user has copied, so it runs only when asked for.
        #[test]
        #[ignore = "writes to the real clipboard"]
        fn windows_gives_the_picture_back() {
            let picture = RgbaImage::from_pixel(3, 2, Rgba([10, 20, 30, 255]));
            write(&prepare(png_of(&picture)).unwrap()).unwrap();
            let back = arboard::Clipboard::new().unwrap().get_image().unwrap();
            assert_eq!((back.width, back.height), (3, 2));
            assert_eq!(back.bytes[..4], [10, 20, 30, 255]);
        }
    }
}
