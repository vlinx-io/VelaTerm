//! Pure-Rust ISO/IEC 18004 QR code encoder (Byte mode, ECC Level L, Versions 1..=20) and compact UTF-8
//! half-block terminal renderer.
//!
//! Renders scannable QR codes directly in the terminal for `vela-server link --qr`,
//! `vela-server pairing show --qr`, and `vela-server start --qr` without pulling in external image or C
//! crates. Versions 1..=20 carry up to 858 UTF-8 bytes at ECC Level L, covering both account device-link
//! URLs (~50 bytes) and E2EE `#pair=` browser pairing URLs (~160 bytes) with ample headroom.

/// ECC Level L specification per QR version (1..=20):
/// `(total_data_codewords, ec_codewords_per_block, group1_blocks, group2_blocks)`.
const VERSION_SPECS_L: [(usize, usize, usize, usize); 20] = [
    (19, 7, 1, 0),    // V1
    (34, 10, 1, 0),   // V2
    (55, 15, 1, 0),   // V3
    (80, 20, 1, 0),   // V4
    (108, 26, 1, 0),  // V5
    (136, 18, 2, 0),  // V6
    (156, 20, 2, 0),  // V7
    (194, 24, 2, 0),  // V8
    (232, 30, 2, 0),  // V9
    (274, 18, 2, 2),  // V10
    (324, 20, 4, 0),  // V11
    (370, 24, 2, 2),  // V12
    (428, 26, 4, 0),  // V13
    (461, 30, 3, 1),  // V14
    (523, 22, 5, 1),  // V15
    (589, 24, 5, 1),  // V16
    (647, 28, 1, 5),  // V17
    (721, 30, 5, 1),  // V18
    (795, 28, 3, 4),  // V19
    (861, 28, 3, 5),  // V20
];

/// Render `text` into a compact UTF-8 half-block QR code string with a 1-module quiet zone.
pub fn render_utf8(text: &str) -> Result<String, String> {
    let matrix = encode_matrix(text.as_bytes())?;
    Ok(render_half_blocks(&matrix, 1))
}

/// Encode raw bytes into a dark=true / light=false square QR module matrix.
pub fn encode_matrix(data: &[u8]) -> Result<Vec<Vec<bool>>, String> {
    let version = select_version(data.len())
        .ok_or_else(|| "URL is too long to encode as a terminal QR code".to_string())?;
    let codewords = build_codewords(version, data);
    let size = 17 + version * 4;
    let mut modules = vec![vec![false; size]; size];
    let mut is_function = vec![vec![false; size]; size];

    draw_function_patterns(version, &mut modules, &mut is_function);
    place_data_bits(&codewords, &mut modules, &is_function);

    let mut best_mask = 0u8;
    let mut best_penalty = u32::MAX;
    let mut best_grid = modules.clone();
    for mask in 0u8..8 {
        let mut candidate = modules.clone();
        apply_mask(mask, &mut candidate, &is_function);
        draw_format_bits(mask, &mut candidate, &mut is_function.clone());
        let penalty = penalty_score(&candidate);
        if penalty < best_penalty {
            best_penalty = penalty;
            best_mask = mask;
            best_grid = candidate;
        }
    }
    // Ensure function map marks format bits consistently (already drawn on best_grid).
    let _ = best_mask;
    Ok(best_grid)
}

fn render_half_blocks(matrix: &[Vec<bool>], border: usize) -> String {
    let n = matrix.len();
    let total = n + border * 2;
    let dark_at = |r: usize, c: usize| -> bool {
        if r < border || c < border || r >= border + n || c >= border + n {
            false
        } else {
            matrix[r - border][c - border]
        }
    };

    // Standard QR codes use dark modules on a light background. Using light quiet-zone frames around dark
    // interior cells works reliably across both dark and light terminal color schemes when we invert to
    // "light background block, dark module cutout": top/bottom light vs dark maps cleanly to UTF-8 half
    // blocks so scanners see a bright quiet zone even on dark terminals.
    let mut out = String::new();
    let mut row = 0;
    while row < total {
        out.push_str("  ");
        for col in 0..total {
            let top_dark = dark_at(row, col);
            let bot_dark = if row + 1 < total {
                dark_at(row + 1, col)
            } else {
                // Pad odd final half-row as part of the surrounding terminal background (dark).
                true
            };
            // Paint light modules as foreground ink so the quiet zone provides high-contrast white border
            // on dark terminals while remaining scannable on light terminals too.
            let ch = match (top_dark, bot_dark) {
                (false, false) => '█',
                (false, true) => '▀',
                (true, false) => '▄',
                (true, true) => ' ',
            };
            out.push(ch);
        }
        out.push('\n');
        row += 2;
    }
    out
}

fn select_version(byte_len: usize) -> Option<usize> {
    for (idx, &(total_data, _, _, _)) in VERSION_SPECS_L.iter().enumerate() {
        let ver = idx + 1;
        let count_bits = if ver <= 9 { 8 } else { 16 };
        let capacity = (total_data * 8 - 4 - count_bits) / 8;
        if byte_len <= capacity {
            return Some(ver);
        }
    }
    None
}

fn build_codewords(version: usize, data: &[u8]) -> Vec<u8> {
    let (total_data, ec_len, g1_blocks, g2_blocks) = VERSION_SPECS_L[version - 1];
    let mut bits: Vec<bool> = Vec::with_capacity(total_data * 8);
    let push_bits = |bits: &mut Vec<bool>, val: usize, len: usize| {
        for i in (0..len).rev() {
            bits.push(((val >> i) & 1) != 0);
        }
    };

    // Byte mode indicator (0100) + character count.
    push_bits(&mut bits, 0b0100, 4);
    let count_bits = if version <= 9 { 8 } else { 16 };
    push_bits(&mut bits, data.len(), count_bits);
    for &b in data {
        push_bits(&mut bits, b as usize, 8);
    }

    // Terminator (up to 4 zero bits) and byte alignment.
    let cap_bits = total_data * 8;
    let term = (cap_bits - bits.len()).min(4);
    push_bits(&mut bits, 0, term);
    while bits.len() % 8 != 0 {
        bits.push(false);
    }

    let mut data_cw = Vec::with_capacity(total_data);
    for chunk in bits.chunks(8) {
        let mut byte = 0u8;
        for &bit in chunk {
            byte = (byte << 1) | u8::from(bit);
        }
        data_cw.push(byte);
    }
    let pads = [0xECu8, 0x11u8];
    let mut pad_idx = 0;
    while data_cw.len() < total_data {
        data_cw.push(pads[pad_idx % 2]);
        pad_idx += 1;
    }

    // Split into Reed-Solomon blocks and interleave.
    let total_blocks = g1_blocks + g2_blocks;
    let g1_data_len = (total_data - g2_blocks) / total_blocks;
    let g2_data_len = g1_data_len + 1;
    let gen = rs_generator_poly(ec_len);

    let mut data_blocks: Vec<Vec<u8>> = Vec::with_capacity(total_blocks);
    let mut ec_blocks: Vec<Vec<u8>> = Vec::with_capacity(total_blocks);
    let mut offset = 0;
    for b in 0..total_blocks {
        let len = if b < g1_blocks { g1_data_len } else { g2_data_len };
        let slice = data_cw[offset..offset + len].to_vec();
        offset += len;
        ec_blocks.push(rs_remainder(&slice, &gen));
        data_blocks.push(slice);
    }

    let max_data_len = if g2_blocks > 0 { g2_data_len } else { g1_data_len };
    let mut out = Vec::with_capacity(total_data + total_blocks * ec_len);
    for i in 0..max_data_len {
        for blk in &data_blocks {
            if i < blk.len() {
                out.push(blk[i]);
            }
        }
    }
    for i in 0..ec_len {
        for blk in &ec_blocks {
            out.push(blk[i]);
        }
    }
    out
}

fn gf_mul(mut x: u8, mut y: u8) -> u8 {
    let mut z = 0u8;
    for _ in 0..8 {
        if (y & 1) != 0 {
            z ^= x;
        }
        let hi = (x & 0x80) != 0;
        x <<= 1;
        if hi {
            x ^= 0x1D; // x^8 + x^4 + x^3 + x^2 + 1 (0x11D)
        }
        y >>= 1;
    }
    z
}

fn rs_generator_poly(degree: usize) -> Vec<u8> {
    let mut poly = vec![1u8];
    let mut root = 1u8;
    for _ in 0..degree {
        let mut next = vec![0u8; poly.len() + 1];
        for (i, &coeff) in poly.iter().enumerate() {
            next[i] ^= coeff;
            next[i + 1] ^= gf_mul(coeff, root);
        }
        poly = next;
        root = gf_mul(root, 0x02);
    }
    // Strip the leading 1 coefficient (`x^degree`).
    poly.remove(0);
    poly
}

fn rs_remainder(data: &[u8], gen: &[u8]) -> Vec<u8> {
    let mut rem = vec![0u8; gen.len()];
    for &byte in data {
        let factor = byte ^ rem.remove(0);
        rem.push(0);
        for (r, &g) in rem.iter_mut().zip(gen.iter()) {
            *r ^= gf_mul(g, factor);
        }
    }
    rem
}

fn set_fn_module(
    r: isize,
    c: isize,
    dark: bool,
    modules: &mut [Vec<bool>],
    is_function: &mut [Vec<bool>],
) {
    let n = modules.len() as isize;
    if r >= 0 && c >= 0 && r < n && c < n {
        let (ru, cu) = (r as usize, c as usize);
        modules[ru][cu] = dark;
        is_function[ru][cu] = true;
    }
}

fn alignment_coords(version: usize) -> Vec<usize> {
    if version == 1 {
        return Vec::new();
    }
    let size = 17 + version * 4;
    let num_align = version / 7 + 2;
    let step = if version == 32 {
        26
    } else {
        ((version * 4 + num_align * 2 + 1) / (num_align * 2 - 2)) * 2
    };
    let mut result = vec![6];
    let mut pos = size - 7;
    for _ in 0..(num_align - 1) {
        result.insert(1, pos);
        pos = pos.saturating_sub(step);
    }
    result
}

fn draw_function_patterns(
    version: usize,
    modules: &mut [Vec<bool>],
    is_function: &mut [Vec<bool>],
) {
    let size = modules.len();

    // Timing lines.
    for i in 0..size {
        set_fn_module(6, i as isize, i % 2 == 0, modules, is_function);
        set_fn_module(i as isize, 6, i % 2 == 0, modules, is_function);
    }

    // Three 7x7 finder patterns with 1-module light separators.
    for &(cr, cc) in &[(3isize, 3isize), (3, size as isize - 4), (size as isize - 4, 3)] {
        for dy in -4isize..=4 {
            for dx in -4isize..=4 {
                let dist = dx.abs().max(dy.abs());
                let dark = dist != 2 && dist != 4;
                set_fn_module(cr + dy, cc + dx, dark, modules, is_function);
            }
        }
    }

    // 5x5 alignment patterns (skipping the three finder corners).
    let coords = alignment_coords(version);
    let k = coords.len();
    for (i, &r) in coords.iter().enumerate() {
        for (j, &c) in coords.iter().enumerate() {
            if (i == 0 && j == 0) || (i == 0 && j == k - 1) || (i == k - 1 && j == 0) {
                continue;
            }
            for dy in -2isize..=2 {
                for dx in -2isize..=2 {
                    let dark = dx.abs().max(dy.abs()) != 1;
                    set_fn_module(r as isize + dy, c as isize + dx, dark, modules, is_function);
                }
            }
        }
    }

    // Reserve format information slots and dark module.
    draw_format_bits(0, modules, is_function);

    // Version information blocks (Versions 7..=40).
    if version >= 7 {
        let mut rem = version;
        for _ in 0..12 {
            rem = (rem << 1) ^ ((rem >> 11) * 0x1F25);
        }
        let bits = (version << 12) | rem;
        for i in 0..18 {
            let dark = ((bits >> i) & 1) != 0;
            let a = size - 11 + (i % 3);
            let b = i / 3;
            set_fn_module(a as isize, b as isize, dark, modules, is_function);
            set_fn_module(b as isize, a as isize, dark, modules, is_function);
        }
    }
}

fn draw_format_bits(mask: u8, modules: &mut [Vec<bool>], is_function: &mut [Vec<bool>]) {
    let size = modules.len() as isize;
    // ECC Level L format prefix is `01`.
    let data = (0b01usize << 3) | (mask as usize);
    let mut rem = data;
    for _ in 0..10 {
        rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    }
    let bits = ((data << 10) | rem) ^ 0x5412;

    for i in 0..=5 {
        set_fn_module(8, i, ((bits >> i) & 1) != 0, modules, is_function);
    }
    set_fn_module(8, 7, ((bits >> 6) & 1) != 0, modules, is_function);
    set_fn_module(8, 8, ((bits >> 7) & 1) != 0, modules, is_function);
    set_fn_module(7, 8, ((bits >> 8) & 1) != 0, modules, is_function);
    for i in 9..15 {
        set_fn_module(14 - i, 8, ((bits >> i) & 1) != 0, modules, is_function);
    }

    for i in 0..8 {
        set_fn_module(8, size - 1 - i, ((bits >> i) & 1) != 0, modules, is_function);
    }
    for i in 8..15 {
        set_fn_module(size - 15 + i, 8, ((bits >> i) & 1) != 0, modules, is_function);
    }
    // Always-dark module.
    set_fn_module(size - 8, 8, true, modules, is_function);
}

fn place_data_bits(codewords: &[u8], modules: &mut [Vec<bool>], is_function: &[Vec<bool>]) {
    let size = modules.len();
    let mut bit_idx = 0usize;
    let total_bits = codewords.len() * 8;

    let mut right = (size - 1) as isize;
    while right >= 1 {
        if right == 6 {
            right = 5;
        }
        let upward = (((size - 1) as isize - right) / 2) % 2 == 0;
        for vert in 0..size {
            let r = if upward { size - 1 - vert } else { vert };
            for j in 0..2 {
                let c = (right - j) as usize;
                if !is_function[r][c] {
                    let dark = if bit_idx < total_bits {
                        ((codewords[bit_idx / 8] >> (7 - (bit_idx % 8))) & 1) != 0
                    } else {
                        false
                    };
                    modules[r][c] = dark;
                    bit_idx += 1;
                }
            }
        }
        right -= 2;
    }
}

fn apply_mask(mask: u8, modules: &mut [Vec<bool>], is_function: &[Vec<bool>]) {
    let size = modules.len();
    for r in 0..size {
        for c in 0..size {
            if is_function[r][c] {
                continue;
            }
            let invert = match mask {
                0 => (r + c) % 2 == 0,
                1 => r % 2 == 0,
                2 => c % 3 == 0,
                3 => (r + c) % 3 == 0,
                4 => (r / 2 + c / 3) % 2 == 0,
                5 => (r * c) % 2 + (r * c) % 3 == 0,
                6 => ((r * c) % 2 + (r * c) % 3) % 2 == 0,
                _ => ((r + c) % 2 + (r * c) % 3) % 2 == 0,
            };
            if invert {
                modules[r][c] = !modules[r][c];
            }
        }
    }
}

fn penalty_score(modules: &[Vec<bool>]) -> u32 {
    let n = modules.len();
    let mut score = 0u32;

    // Adjacent runs in rows and columns.
    for i in 0..n {
        let mut row_run = 1usize;
        let mut col_run = 1usize;
        for j in 1..n {
            if modules[i][j] == modules[i][j - 1] {
                row_run += 1;
                if row_run == 5 {
                    score += 3;
                } else if row_run > 5 {
                    score += 1;
                }
            } else {
                row_run = 1;
            }
            if modules[j][i] == modules[j - 1][i] {
                col_run += 1;
                if col_run == 5 {
                    score += 3;
                } else if col_run > 5 {
                    score += 1;
                }
            } else {
                col_run = 1;
            }
        }
    }

    // 2x2 same-color blocks.
    for r in 0..(n - 1) {
        for c in 0..(n - 1) {
            let v = modules[r][c];
            if modules[r][c + 1] == v && modules[r + 1][c] == v && modules[r + 1][c + 1] == v {
                score += 3;
            }
        }
    }

    // Dark/light balance penalty.
    let dark: usize = modules
        .iter()
        .map(|row| row.iter().filter(|&&b| b).count())
        .sum();
    let total = n * n;
    let k = ((dark * 20).abs_diff(total * 10) + total - 1) / total;
    score += (k as u32).saturating_sub(1) * 10;
    score
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_device_link_and_pairing_urls_with_valid_finder_patterns() {
        let short = encode_matrix(b"https://velaterm.com/link?code=ABCD").unwrap();
        // Version 2 (25x25) or Version 3 (29x29).
        assert_eq!(short.len(), 29);
        // Top-left 7x7 finder outer ring and center 3x3 must be dark.
        assert!(short[0][0] && short[0][6] && short[6][0] && short[6][6]);
        assert!(!short[1][1] && short[2][2] && short[3][3] && short[4][4]);

        // Compact binary `#pair=` URL (~97 bytes) fits cleanly in QR Version 5 (37x37, 20 rows).
        let compact_url = format!("https://10.10.10.66:8799/#pair={}", "A".repeat(66));
        let compact_matrix = encode_matrix(compact_url.as_bytes()).unwrap();
        assert_eq!(compact_matrix.len(), 37);
        let compact_rendered = render_utf8(&compact_url).unwrap();
        assert_eq!(compact_rendered.lines().count(), 20);
        assert!(compact_rendered.contains('█'));

        // Long `#pair=` E2EE browser pairing URL (~165 bytes).
        let long_url = format!(
            "https://192.168.1.42:8799/#pair={}",
            "a".repeat(130)
        );
        let matrix = encode_matrix(long_url.as_bytes()).unwrap();
        assert!(matrix.len() >= 45);
        let rendered = render_utf8(&long_url).unwrap();
        assert!(rendered.lines().count() >= 24);
        assert!(rendered.contains('█'));
    }
}
