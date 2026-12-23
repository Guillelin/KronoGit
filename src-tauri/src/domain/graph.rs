//! Layout topológico del grafo de commits.

use serde::Serialize;

#[derive(Serialize, Clone, Copy, Debug, PartialEq)]
pub struct Edge {
    pub from: usize,
    pub to: usize,
    pub color: usize,
}

/// Una fila del grafo: `top` llega desde la fila anterior hasta el centro y
/// `bottom` va del centro a la fila siguiente.
#[derive(Serialize, Debug, Default)]
pub struct Row {
    pub lane: usize,
    pub color: usize,
    pub top: Vec<Edge>,
    pub bottom: Vec<Edge>,
}

/// Asigna carriles. `commits` debe venir en orden topológico (hijos antes que padres).
pub fn layout<T: PartialEq + Clone>(commits: &[(T, Vec<T>)]) -> Vec<Row> {
    // Cada carril activo guarda el commit que espera y su color.
    let mut lanes: Vec<Option<(T, usize)>> = vec![];
    let mut next_color = 0;
    let mut rows = Vec::with_capacity(commits.len());

    fn free_lane<T>(lanes: &mut Vec<Option<T>>) -> usize {
        lanes.iter().position(Option::is_none).unwrap_or_else(|| {
            lanes.push(None);
            lanes.len() - 1
        })
    }

    for (id, parents) in commits {
        let waiting = lanes
            .iter()
            .position(|l| l.as_ref().is_some_and(|(o, _)| o == id));
        let lane = waiting.unwrap_or_else(|| free_lane(&mut lanes));
        let color = match &lanes[lane] {
            Some((_, c)) => *c,
            None => {
                next_color += 1;
                next_color - 1
            }
        };

        let mut row = Row {
            lane,
            color,
            ..Row::default()
        };
        for (i, slot) in lanes.iter_mut().enumerate() {
            let Some((oid, c)) = slot else { continue };
            let color = *c;
            if oid == id {
                row.top.push(Edge {
                    from: i,
                    to: lane,
                    color,
                });
                *slot = None;
            } else {
                row.top.push(Edge {
                    from: i,
                    to: i,
                    color,
                });
                row.bottom.push(Edge {
                    from: i,
                    to: i,
                    color,
                });
            }
        }

        for (n, parent) in parents.iter().enumerate() {
            // El primer padre continúa el carril; los demás se unen a uno existente o abren otro.
            let existing = lanes
                .iter()
                .position(|l| n > 0 && l.as_ref().is_some_and(|(o, _)| o == parent));
            let to = existing.unwrap_or_else(|| {
                if n == 0 {
                    lanes[lane] = Some((parent.clone(), color));
                    return lane;
                }
                let free = free_lane(&mut lanes);
                lanes[free] = Some((parent.clone(), next_color));
                next_color += 1;
                free
            });
            let color = lanes[to].as_ref().map_or(color, |(_, c)| *c);
            row.bottom.push(Edge {
                from: lane,
                to,
                color,
            });
        }
        while lanes.last().is_some_and(Option::is_none) {
            lanes.pop();
        }
        rows.push(row);
    }
    rows
}

#[cfg(test)]
mod tests {
    use super::*;

    fn edge(from: usize, to: usize, color: usize) -> Edge {
        Edge { from, to, color }
    }

    #[test]
    fn linear_history_uses_one_lane() {
        let rows = layout(&[(3, vec![2]), (2, vec![1]), (1, vec![])]);
        assert!(rows.iter().all(|r| r.lane == 0 && r.color == 0));
        assert!(rows[0].top.is_empty());
        assert!(rows[2].bottom.is_empty());
    }

    #[test]
    fn merge_opens_a_lane_and_the_fork_point_closes_it() {
        // 4 = merge(3, 2); 3 y 2 salen de 1.
        let rows = layout(&[(4, vec![3, 2]), (3, vec![1]), (2, vec![1]), (1, vec![])]);
        assert_eq!(
            rows.iter().map(|r| r.lane).collect::<Vec<_>>(),
            [0, 0, 1, 0]
        );
        assert_eq!(rows[0].bottom, [edge(0, 0, 0), edge(0, 1, 1)]);
        assert_eq!(rows[3].top, [edge(0, 0, 0), edge(1, 0, 1)]);
    }

    #[test]
    fn every_edge_connects_to_the_next_row() {
        // Dos puntas, un octopus y una raíz independiente que reutiliza carril.
        let rows = layout(&[
            (9, vec![7, 6, 5]),
            (8, vec![6]),
            (7, vec![5]),
            (6, vec![5]),
            (5, vec![]),
            (1, vec![]),
        ]);
        for pair in rows.windows(2) {
            let mut below: Vec<_> = pair[0].bottom.iter().map(|e| (e.to, e.color)).collect();
            let mut above: Vec<_> = pair[1].top.iter().map(|e| (e.from, e.color)).collect();
            below.sort();
            below.dedup();
            above.sort();
            assert_eq!(below, above);
        }
        assert_eq!(rows[5].lane, 0);
    }
}
