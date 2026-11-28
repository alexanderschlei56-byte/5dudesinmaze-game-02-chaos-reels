"""Package fully settled CHAOS REELS books in Stake's static upload format."""

from argparse import ArgumentParser
from decimal import Decimal
import json
from pathlib import Path
from tempfile import TemporaryDirectory

import zstandard


MAX_WEIGHT = (1 << 64) - 1
BOOKS_FILE = 'books_BASE.jsonl.zst'
WEIGHTS_FILE = 'lookUpTable_BASE_0.csv'


def parse_row(line, line_number, previous_id, max_payout):
    def require(condition, message):
        if not condition:
            raise ValueError(f'Book line {line_number}: {message}')

    try:
        row = json.loads(line, parse_float=Decimal)
    except ValueError as error:
        raise ValueError(f'Book line {line_number}: invalid JSON') from error

    require(isinstance(row, dict), 'expected a weighted book object')
    book_id = row.get('id')
    weight = row.get('weight')
    payout = row.get('payoutMultiplier')
    events = row.get('events')

    require(type(book_id) is int and book_id >= 0 and book_id > previous_id,
            'IDs must be non-negative integers in increasing order')
    require(type(weight) is int and 0 <= weight <= MAX_WEIGHT, 'weight must be a uint64')
    require(type(payout) is int and 0 <= payout <= max_payout and payout % 10 == 0,
            'payout must be in Stake 0.10× steps within the supplied cap')
    require(isinstance(events, list) and len(events) >= 2, 'missing ordered events')
    for index, event in enumerate(events):
        require(isinstance(event, dict) and type(event.get('index')) is int and event['index'] == index,
                f'event {index} has an invalid index')
    require(events[0].get('type') == 'spin_start' and events[-1].get('type') == 'final',
            'spin_start and final must bracket the book')
    total_win = events[-1].get('totalWin')
    require(type(total_win) in (int, Decimal) and total_win * 100 == payout,
            'the final win must agree exactly with the settled payout')

    # Decode again to preserve the normal JSON number types in the output. Decimal is only
    # needed for checking exact agreement between the final event and the integer LUT.
    return json.loads(line), book_id, weight, payout


def write_package(source, output, max_payout):
    if type(max_payout) is not int or max_payout <= 0 or max_payout % 10:
        raise ValueError('The shared max payout must be a positive integer at Stake precision')
    if output.exists():
        raise FileExistsError(output)

    with TemporaryDirectory(prefix='.chaos-reels-books-', dir=output.parent) as temporary:
        staging = Path(temporary)
        previous_id, total_weight, weighted_payout = -1, 0, 0
        count = 0

        with (source.open(encoding='utf-8') as rows,
              (staging / WEIGHTS_FILE).open('w', encoding='utf-8', newline='\n') as weights,
              (staging / BOOKS_FILE).open('wb') as compressed,
              zstandard.ZstdCompressor(level=9).stream_writer(compressed, closefd=False) as books):
            for line_number, line in enumerate(rows, 1):
                row, book_id, weight, payout = parse_row(line, line_number, previous_id, max_payout)
                previous_id = book_id
                total_weight += weight
                if total_weight > MAX_WEIGHT:
                    raise ValueError('Sum of weights exceeds uint64')
                weighted_payout += weight * payout
                count += 1

                book = {'id': book_id, 'payoutMultiplier': payout, 'events': row['events']}
                books.write((json.dumps(book, separators=(',', ':'), allow_nan=False) + '\n').encode('utf-8'))
                weights.write(f'{book_id},{weight},{payout}\n')

        if not total_weight:
            raise ValueError('The package needs at least one outcome with positive weight')

        manifest = {'modes': [{'name': 'BASE', 'cost': 1, 'events': BOOKS_FILE, 'weights': WEIGHTS_FILE}]}
        (staging / 'index.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')

        output.mkdir()
        published = []
        try:
            for name in (BOOKS_FILE, WEIGHTS_FILE, 'index.json'):
                target = output / name
                (staging / name).rename(target)
                published.append(target)
        except OSError:
            for target in published:
                target.unlink()
            output.rmdir()
            raise

    return {'outcomes': count, 'totalWeight': total_weight, 'weightedRtp': str(Decimal(weighted_payout) / (total_weight * 100))}


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path, help='ordered JSONL of settled, weighted books')
    parser.add_argument('output', type=Path, help='a new directory for Stake upload files')
    parser.add_argument('--max-payout', required=True, type=int, help='shared Math cap in integer book units')
    args = parser.parse_args()
    print(json.dumps(write_package(args.input, args.output, args.max_payout)))


if __name__ == '__main__':
    main()
