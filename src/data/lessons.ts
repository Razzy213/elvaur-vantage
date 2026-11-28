import type { LessonItem } from '../types';

export const LESSONS: LessonItem[] = [
  {
    title: 'Money basics',
    body: 'Money is a tool for exchanging value and making choices. Separate what you own, what you owe, what you earn, and what you spend.',
    question: 'Which entry is income?',
    options: ['A salary payment', 'A grocery purchase', 'A loan repayment'],
    answerIndex: 0,
  },
  {
    title: 'Saving',
    body: 'A saving goal has a purpose, an amount, and a timeframe. Track contributions separately from everyday spending.',
    question: 'What makes a saving goal measurable?',
    options: ['A purpose and target amount', 'Buying whenever you feel like it', 'Avoiding all records'],
    answerIndex: 0,
  },
  {
    title: 'Budgeting',
    body: 'A budget is a plan for available money. Compare the plan with actual spending and update it as circumstances change.',
    question: 'What should a budget be compared with?',
    options: ["Other people's lifestyles", 'Actual income and spending', "Only last year's goals"],
    answerIndex: 1,
  },
  {
    title: 'Spending',
    body: 'A waiting period creates space to review an optional purchase. Consider its usefulness and ongoing costs.',
    question: 'What helps you reconsider an optional purchase?',
    options: ['A waiting period', 'A countdown advertisement', 'Buying immediately'],
    answerIndex: 0,
  },
  {
    title: 'Banking',
    body: 'Bank accounts can serve different purposes. Compare fees, access, and terms; keep credentials private.',
    question: 'Which detail should you compare between accounts?',
    options: ['Their logo', 'Fees and account terms', 'Their social follower count'],
    answerIndex: 1,
  },
  {
    title: 'Debt',
    body: 'Debt is money owed. Interest and fees can increase its cost. A repayment record helps track balances and due dates.',
    question: 'What can increase the cost of debt?',
    options: ['Interest and fees', 'A record of due dates', 'Reading the terms'],
    answerIndex: 0,
  },
  {
    title: 'Investing',
    body: 'Investments can rise or fall in value. Risk, costs, and the length of time you can leave money invested all matter. No return is guaranteed.',
    question: 'Are investment returns guaranteed?',
    options: ['Yes, always', 'Only when popular', 'No'],
    answerIndex: 2,
  },
  {
    title: 'Compounding',
    body: 'Contributions, time, costs, and uncertain returns all affect growth. Compounding means returns can themselves produce returns, while losses remain possible.',
    question: 'What describes compounding?',
    options: ['Returns earning further returns', 'Guaranteed profit', 'Spending an entire balance'],
    answerIndex: 0,
  },
  {
    title: 'Income streams',
    body: 'Record different income streams separately so you can see their reliability and timing. Business revenue and personal take-home income are distinct measures.',
    question: 'Why separate business revenue from personal income?',
    options: ['They describe different measures', 'To count the same money twice', 'They are always identical'],
    answerIndex: 0,
  },
  {
    title: 'Money psychology',
    body: 'Notice the situation and feeling before a purchase. A reflection log can reveal repeated triggers and help you make deliberate choices.',
    question: 'What can a spending reflection record?',
    options: ['Only the price', 'The trigger and feeling', "Someone else's password"],
    answerIndex: 1,
  },
];
