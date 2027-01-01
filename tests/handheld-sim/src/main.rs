//! A stdio adapter for an in-memory simulated handheld. No USB access.
use nspire_link::Transport;
use nspire_sim::{Model, Screen, SimCalculator};
use std::io::{self, BufRead};
use std::time::Duration;

fn hex(data: &[u8]) {
    let mut line = String::with_capacity(data.len() * 2);
    for b in data {
        use std::fmt::Write;
        write!(line, "{b:02x}").unwrap();
    }
    println!("{line}");
}
fn main() {
    let model = match std::env::args().nth(1).as_deref() {
        Some("cx2") => Model::NspireCx2,
        Some("cas") => Model::NspireCx2Cas,
        Some("t") => Model::NspireCx2T,
        _ => Model::NspireCx2TCas,
    };
    let mut sim = SimCalculator::new(model.profile());
    sim.set_screen(Screen::test_pattern(320, 240, 16));
    let mut buffer = [0; 4096];
    for line in io::stdin().lock().lines().map_while(Result::ok) {
        match line.as_str() {
            "IN" => match sim.read(&mut buffer, Duration::from_millis(1600)) {
                Ok(count) => hex(&buffer[..count]),
                Err(e) => println!("!{e:?}"),
            },
            "KEYS" => hex(&sim
                .keys()
                .iter()
                .flat_map(|k| [k.ascii, k.scancode, k.modifier])
                .collect::<Vec<_>>()),
            "RGB" => hex(&sim.visible_screen().to_rgb()),
            "RESET" => println!("{:?}", sim.reset()),
            "WAIT" => {
                sim.advance(Duration::from_millis(650));
                println!("OK");
            }
            _ if line.starts_with("OUT ") => {
                let data = &line[4..];
                assert!(data.len() <= 124);
                let bytes: Vec<u8> = (0..data.len())
                    .step_by(2)
                    .map(|i| u8::from_str_radix(&data[i..i + 2], 16).unwrap())
                    .collect();
                println!("{:?}", sim.write(&bytes, Duration::from_millis(1000)));
            }
            _ => println!("!unknown"),
        }
    }
}
