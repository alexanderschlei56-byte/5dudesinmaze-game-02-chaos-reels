from io import TextIOWrapper
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

import zstandard

from stake_package import BOOKS_FILE, MAX_WEIGHT, WEIGHTS_FILE, write_package


def book(book_id, payout, weight):
    return {'id': book_id, 'payoutMultiplier': payout, 'weight': weight, 'events': [
        {'index': 0, 'type': 'spin_start'},
        {'index': 1, 'type': 'final', 'totalWin': payout / 100},
    ]}


class StakePackageTests(TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.source = self.root / 'books.jsonl'
        self.output = self.root / 'release'

    def write_books(self, *books):
        self.source.write_text(''.join(json.dumps(row) + '\n' for row in books), encoding='utf-8')

    def test_manifest_books_and_lut_agree(self):
        self.write_books(book(2, 0, 9), book(4, 130, 1))
        report = write_package(self.source, self.output, 1_000_000)
        self.assertEqual(report, {
            'outcomes': 2, 'totalWeight': 10, 'weightedRtp': '0.13',
            'maxPaidPayoutMultiplier': 130, 'maxWinWeight': 0,
        })

        manifest = json.loads((self.output / 'index.json').read_text(encoding='utf-8'))
        self.assertEqual(manifest['modes'], [{'name': 'BASE', 'cost': 1, 'events': BOOKS_FILE, 'weights': WEIGHTS_FILE}])
        self.assertEqual((self.output / WEIGHTS_FILE).read_text(encoding='utf-8'), '2,9,0\n4,1,130\n')
        with (self.output / BOOKS_FILE).open('rb') as compressed:
            with TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(compressed), encoding='utf-8') as rows:
                self.assertEqual([(row['id'], row['payoutMultiplier']) for row in map(json.loads, rows)], [(2, 0), (4, 130)])

    def test_unsettled_or_over_cap_payouts_are_rejected(self):
        for invalid in (book(0, 129, 1), book(0, 1_000_010, 1)):
            self.write_books(invalid)
            with self.assertRaisesRegex(ValueError, 'Stake 0.10× steps'):
                write_package(self.source, self.output, 1_000_000)
            self.assertFalse(self.output.exists())

        other_win = book(0, 130, 1)
        other_win['events'][-1]['totalWin'] = 1.286
        self.write_books(other_win)
        with self.assertRaisesRegex(ValueError, 'final win must agree'):
            write_package(self.source, self.output, 1_000_000)
        self.assertFalse(self.output.exists())

    def test_uint64_sum_and_duplicate_ids_are_rejected(self):
        self.write_books(book(0, 0, MAX_WEIGHT), book(1, 130, 1))
        with self.assertRaisesRegex(ValueError, 'Sum of weights exceeds uint64'):
            write_package(self.source, self.output, 1_000_000)
        self.assertFalse(self.output.exists())

        self.write_books(book(0, 0, 1), book(0, 130, 1))
        with self.assertRaisesRegex(ValueError, 'in increasing order'):
            write_package(self.source, self.output, 1_000_000)
        self.assertFalse(self.output.exists())

    def test_provider_size_and_paid_outcome_rules(self):
        self.write_books(book(0, 0, 1), book(1, 130, 0))
        with self.assertRaisesRegex(ValueError, 'positive-weight outcome must pay'):
            write_package(self.source, self.output, 1_000_000)
        self.assertFalse(self.output.exists())

        self.write_books(book(0, 130, 1))
        with patch('stake_package.MAX_BOOK_BYTES', 8):
            with self.assertRaisesRegex(ValueError, 'uncompressed Book exceeds'):
                write_package(self.source, self.output, 1_000_000)
        with patch('stake_package.MAX_COMPRESSED_BYTES', 8):
            with self.assertRaisesRegex(ValueError, 'Compressed Books file exceeds'):
                write_package(self.source, self.output, 1_000_000)
        self.assertFalse(self.output.exists())

    def test_release_mode_uses_exact_weighted_rtp_bounds(self):
        self.write_books(book(0, 0, 41), book(1, 100, 959))
        with self.assertRaisesRegex(ValueError, 'weighted RTP must be between'):
            write_package(self.source, self.output, 1_000_000, release=True)
        self.write_books(book(0, 0, 32), book(1, 100, 968))
        with self.assertRaisesRegex(ValueError, 'weighted RTP must be between'):
            write_package(self.source, self.output, 1_000_000, release=True)
        self.assertFalse(self.output.exists())
        self.write_books(book(0, 0, 4), book(1, 100, 96))
        report = write_package(self.source, self.output, 100, release=True)
        self.assertEqual(report['weightedRtp'], '0.96')

    def test_release_requires_a_positive_weight_maximum_win(self):
        self.write_books(book(0, 0, 4), book(1, 100, 96), book(2, 1_000_000, 0))
        with self.assertRaisesRegex(ValueError, 'maximum payout must have positive weight'):
            write_package(self.source, self.output, 1_000_000, release=True)
        self.assertFalse(self.output.exists())

        self.write_books(book(0, 0, 31_247), book(1, 1_000_000, 3))
        report = write_package(self.source, self.output, 1_000_000, release=True)
        self.assertEqual(report['maxPaidPayoutMultiplier'], 1_000_000)

    def test_release_checks_exact_weighted_maximum_win_frequency(self):
        self.write_books(book(0, 0, 409_999), book(1, 100, 9_590_000), book(2, 1_000_000, 1))
        with self.assertRaisesRegex(ValueError, 'more frequent than 1 in 10,000,000'):
            write_package(self.source, self.output, 1_000_000, release=True)
        self.assertFalse(self.output.exists())

        self.write_books(book(0, 0, 409_998), book(1, 100, 9_590_000), book(2, 1_000_000, 1))
        report = write_package(self.source, self.output, 1_000_000, release=True)
        self.assertEqual(report['maxWinWeight'], 1)
        self.assertEqual(report['totalWeight'], 9_999_999)
