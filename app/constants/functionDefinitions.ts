export interface FunctionDefinition {
  name: string;
  category: 'Math' | 'Statistical' | 'Text' | 'Logical' | 'Date' | 'Lookup' | 'Financial';
  syntax: string;
  description: string;
  params: string[];
  minArgs: number;
}

export const FUNCTION_DEFINITIONS: Record<string, FunctionDefinition> = {
  // Math & Trig
  SUM: {
    name: 'SUM',
    category: 'Math',
    syntax: 'SUM(number1, [number2], ...)',
    description: 'Adds all the numbers in a range of cells.',
    params: ['number1', '[number2]', '...'],
    minArgs: 1
  },
  SUMIF: {
    name: 'SUMIF',
    category: 'Math',
    syntax: 'SUMIF(range, criteria, [sum_range])',
    description: 'Adds the cells specified by a given condition or criteria.',
    params: ['range', 'criteria', '[sum_range]'],
    minArgs: 2
  },
  SUMIFS: {
    name: 'SUMIFS',
    category: 'Math',
    syntax: 'SUMIFS(sum_range, criteria_range1, criteria1, ...)',
    description: 'Adds the cells in a range that meet multiple criteria.',
    params: ['sum_range', 'criteria_range1', 'criteria1', '...'],
    minArgs: 3
  },
  SUMPRODUCT: {
    name: 'SUMPRODUCT',
    category: 'Math',
    syntax: 'SUMPRODUCT(array1, [array2], ...)',
    description: 'Multiplies corresponding components in the given arrays and returns the sum of those products.',
    params: ['array1', '[array2]', '...'],
    minArgs: 1
  },
  PRODUCT: {
    name: 'PRODUCT',
    category: 'Math',
    syntax: 'PRODUCT(number1, [number2], ...)',
    description: 'Multiplies all the numbers given as arguments and returns the product.',
    params: ['number1', '[number2]', '...'],
    minArgs: 1
  },
  ROUND: {
    name: 'ROUND',
    category: 'Math',
    syntax: 'ROUND(number, num_digits)',
    description: 'Rounds a number to a specified number of digits.',
    params: ['number', 'num_digits'],
    minArgs: 2
  },
  ROUNDUP: {
    name: 'ROUNDUP',
    category: 'Math',
    syntax: 'ROUNDUP(number, num_digits)',
    description: 'Rounds a number up, away from 0 (zero).',
    params: ['number', 'num_digits'],
    minArgs: 2
  },
  ROUNDDOWN: {
    name: 'ROUNDDOWN',
    category: 'Math',
    syntax: 'ROUNDDOWN(number, num_digits)',
    description: 'Rounds a number down, toward 0 (zero).',
    params: ['number', 'num_digits'],
    minArgs: 2
  },
  INT: {
    name: 'INT',
    category: 'Math',
    syntax: 'INT(number)',
    description: 'Rounds a number down to the nearest integer.',
    params: ['number'],
    minArgs: 1
  },
  TRUNC: {
    name: 'TRUNC',
    category: 'Math',
    syntax: 'TRUNC(number, [num_digits])',
    description: 'Truncates a number to an integer by removing the fractional part.',
    params: ['number', '[num_digits]'],
    minArgs: 1
  },
  CEILING: {
    name: 'CEILING',
    category: 'Math',
    syntax: 'CEILING(number, significance)',
    description: 'Rounds a number up to the nearest multiple of significance.',
    params: ['number', 'significance'],
    minArgs: 2
  },
  FLOOR: {
    name: 'FLOOR',
    category: 'Math',
    syntax: 'FLOOR(number, significance)',
    description: 'Rounds a number down, toward zero, to the nearest multiple of significance.',
    params: ['number', 'significance'],
    minArgs: 2
  },
  MROUND: {
    name: 'MROUND',
    category: 'Math',
    syntax: 'MROUND(number, multiple)',
    description: 'Returns a number rounded to the desired multiple.',
    params: ['number', 'multiple'],
    minArgs: 2
  },
  ABS: {
    name: 'ABS',
    category: 'Math',
    syntax: 'ABS(number)',
    description: 'Returns the absolute value of a number (without its sign).',
    params: ['number'],
    minArgs: 1
  },
  SIGN: {
    name: 'SIGN',
    category: 'Math',
    syntax: 'SIGN(number)',
    description: 'Returns the sign of a number: 1 if positive, 0 if zero, -1 if negative.',
    params: ['number'],
    minArgs: 1
  },
  SQRT: {
    name: 'SQRT',
    category: 'Math',
    syntax: 'SQRT(number)',
    description: 'Returns the positive square root of a number.',
    params: ['number'],
    minArgs: 1
  },
  POWER: {
    name: 'POWER',
    category: 'Math',
    syntax: 'POWER(number, power)',
    description: 'Returns the result of a number raised to a given power.',
    params: ['number', 'power'],
    minArgs: 2
  },
  MOD: {
    name: 'MOD',
    category: 'Math',
    syntax: 'MOD(number, divisor)',
    description: 'Returns the remainder after a number is divided by a divisor.',
    params: ['number', 'divisor'],
    minArgs: 2
  },
  PI: {
    name: 'PI',
    category: 'Math',
    syntax: 'PI()',
    description: 'Returns the mathematical constant pi, accurate to 15 digits.',
    params: [],
    minArgs: 0
  },
  LOG: {
    name: 'LOG',
    category: 'Math',
    syntax: 'LOG(number, [base])',
    description: 'Returns the logarithm of a number to the base you specify.',
    params: ['number', '[base]'],
    minArgs: 1
  },
  LOG10: {
    name: 'LOG10',
    category: 'Math',
    syntax: 'LOG10(number)',
    description: 'Returns the base-10 logarithm of a number.',
    params: ['number'],
    minArgs: 1
  },
  LN: {
    name: 'LN',
    category: 'Math',
    syntax: 'LN(number)',
    description: 'Returns the natural logarithm of a number.',
    params: ['number'],
    minArgs: 1
  },
  EXP: {
    name: 'EXP',
    category: 'Math',
    syntax: 'EXP(number)',
    description: 'Returns e raised to the power of a given number.',
    params: ['number'],
    minArgs: 1
  },
  SIN: {
    name: 'SIN',
    category: 'Math',
    syntax: 'SIN(number)',
    description: 'Returns the sine of the given angle in radians.',
    params: ['number'],
    minArgs: 1
  },
  COS: {
    name: 'COS',
    category: 'Math',
    syntax: 'COS(number)',
    description: 'Returns the cosine of the given angle in radians.',
    params: ['number'],
    minArgs: 1
  },
  TAN: {
    name: 'TAN',
    category: 'Math',
    syntax: 'TAN(number)',
    description: 'Returns the tangent of the given angle in radians.',
    params: ['number'],
    minArgs: 1
  },
  RAND: {
    name: 'RAND',
    category: 'Math',
    syntax: 'RAND()',
    description: 'Returns an evenly distributed random real number greater than or equal to 0 and less than 1.',
    params: [],
    minArgs: 0
  },
  RANDBETWEEN: {
    name: 'RANDBETWEEN',
    category: 'Math',
    syntax: 'RANDBETWEEN(bottom, top)',
    description: 'Returns a random integer number between the numbers you specify.',
    params: ['bottom', 'top'],
    minArgs: 2
  },

  // Statistical
  AVERAGE: {
    name: 'AVERAGE',
    category: 'Statistical',
    syntax: 'AVERAGE(number1, [number2], ...)',
    description: 'Returns the average (arithmetic mean) of the arguments.',
    params: ['number1', '[number2]', '...'],
    minArgs: 1
  },
  AVERAGEIF: {
    name: 'AVERAGEIF',
    category: 'Statistical',
    syntax: 'AVERAGEIF(range, criteria, [average_range])',
    description: 'Returns the average (arithmetic mean) of all the cells in a range that meet a given condition.',
    params: ['range', 'criteria', '[average_range]'],
    minArgs: 2
  },
  MEDIAN: {
    name: 'MEDIAN',
    category: 'Statistical',
    syntax: 'MEDIAN(number1, [number2], ...)',
    description: 'Returns the median (middle value) of the given numbers.',
    params: ['number1', '[number2]', '...'],
    minArgs: 1
  },
  MODE: {
    name: 'MODE',
    category: 'Statistical',
    syntax: 'MODE(number1, [number2], ...)',
    description: 'Returns the most frequently occurring value in an array or range of data.',
    params: ['number1', '[number2]', '...'],
    minArgs: 1
  },
  STDEV: {
    name: 'STDEV',
    category: 'Statistical',
    syntax: 'STDEV(number1, [number2], ...)',
    description: 'Estimates standard deviation based on a sample.',
    params: ['number1', '[number2]', '...'],
    minArgs: 1
  },
  VAR: {
    name: 'VAR',
    category: 'Statistical',
    syntax: 'VAR(number1, [number2], ...)',
    description: 'Estimates variance based on a sample.',
    params: ['number1', '[number2]', '...'],
    minArgs: 1
  },
  COUNT: {
    name: 'COUNT',
    category: 'Statistical',
    syntax: 'COUNT(value1, [value2], ...)',
    description: 'Counts how many numbers are in the list of arguments.',
    params: ['value1', '[value2]', '...'],
    minArgs: 1
  },
  COUNTA: {
    name: 'COUNTA',
    category: 'Statistical',
    syntax: 'COUNTA(value1, [value2], ...)',
    description: 'Counts the number of cells that are not empty in a range.',
    params: ['value1', '[value2]', '...'],
    minArgs: 1
  },
  COUNTBLANK: {
    name: 'COUNTBLANK',
    category: 'Statistical',
    syntax: 'COUNTBLANK(range)',
    description: 'Counts empty cells in a specified range of cells.',
    params: ['range'],
    minArgs: 1
  },
  COUNTIF: {
    name: 'COUNTIF',
    category: 'Statistical',
    syntax: 'COUNTIF(range, criteria)',
    description: 'Counts the number of cells within a range that meet the given condition.',
    params: ['range', 'criteria'],
    minArgs: 2
  },
  COUNTIFS: {
    name: 'COUNTIFS',
    category: 'Statistical',
    syntax: 'COUNTIFS(criteria_range1, criteria1, ...)',
    description: 'Counts the number of cells specified by a given set of conditions or criteria.',
    params: ['criteria_range1', 'criteria1', '...'],
    minArgs: 2
  },
  MAX: {
    name: 'MAX',
    category: 'Statistical',
    syntax: 'MAX(number1, [number2], ...)',
    description: 'Returns the largest value in a set of values.',
    params: ['number1', '[number2]', '...'],
    minArgs: 1
  },
  MIN: {
    name: 'MIN',
    category: 'Statistical',
    syntax: 'MIN(number1, [number2], ...)',
    description: 'Returns the smallest number in a set of values.',
    params: ['number1', '[number2]', '...'],
    minArgs: 1
  },
  MAXIFS: {
    name: 'MAXIFS',
    category: 'Statistical',
    syntax: 'MAXIFS(max_range, criteria_range1, criteria1, ...)',
    description: 'Returns the maximum value among cells specified by a given set of conditions.',
    params: ['max_range', 'criteria_range1', 'criteria1', '...'],
    minArgs: 3
  },
  MINIFS: {
    name: 'MINIFS',
    category: 'Statistical',
    syntax: 'MINIFS(min_range, criteria_range1, criteria1, ...)',
    description: 'Returns the minimum value among cells specified by a given set of conditions.',
    params: ['min_range', 'criteria_range1', 'criteria1', '...'],
    minArgs: 3
  },
  LARGE: {
    name: 'LARGE',
    category: 'Statistical',
    syntax: 'LARGE(array, k)',
    description: 'Returns the k-th largest value in a data set.',
    params: ['array', 'k'],
    minArgs: 2
  },
  SMALL: {
    name: 'SMALL',
    category: 'Statistical',
    syntax: 'SMALL(array, k)',
    description: 'Returns the k-th smallest value in a data set.',
    params: ['array', 'k'],
    minArgs: 2
  },
  RANK: {
    name: 'RANK',
    category: 'Statistical',
    syntax: 'RANK(number, ref, [order])',
    description: 'Returns the rank of a number in a list of numbers.',
    params: ['number', 'ref', '[order]'],
    minArgs: 2
  },

  // Logical
  IF: {
    name: 'IF',
    category: 'Logical',
    syntax: 'IF(logical_test, value_if_true, [value_if_false])',
    description: 'Specifies a logical test to perform and returns one value for TRUE and another for FALSE.',
    params: ['logical_test', 'value_if_true', '[value_if_false]'],
    minArgs: 2
  },
  IFS: {
    name: 'IFS',
    category: 'Logical',
    syntax: 'IFS(logical_test1, value_if_true1, ...)',
    description: 'Checks whether one or more conditions are met and returns a value that corresponds to the first TRUE condition.',
    params: ['logical_test1', 'value_if_true1', '...'],
    minArgs: 2
  },
  SWITCH: {
    name: 'SWITCH',
    category: 'Logical',
    syntax: 'SWITCH(expression, value1, result1, [default_or_value2], ...)',
    description: 'Evaluates an expression against a list of values and returns the matching result.',
    params: ['expression', 'value1', 'result1', '[default_or_value2]', '...'],
    minArgs: 3
  },
  IFERROR: {
    name: 'IFERROR',
    category: 'Logical',
    syntax: 'IFERROR(value, value_if_error)',
    description: 'Returns a value you specify if a formula evaluates to an error; otherwise, returns the result of the formula.',
    params: ['value', 'value_if_error'],
    minArgs: 2
  },
  IFNA: {
    name: 'IFNA',
    category: 'Logical',
    syntax: 'IFNA(value, value_if_na)',
    description: 'Returns the value you specify if the expression resolves to #N/A; otherwise returns the result.',
    params: ['value', 'value_if_na'],
    minArgs: 2
  },
  AND: {
    name: 'AND',
    category: 'Logical',
    syntax: 'AND(logical1, [logical2], ...)',
    description: 'Checks whether all arguments are TRUE, and returns TRUE if all arguments are TRUE.',
    params: ['logical1', '[logical2]', '...'],
    minArgs: 1
  },
  OR: {
    name: 'OR',
    category: 'Logical',
    syntax: 'OR(logical1, [logical2], ...)',
    description: 'Checks whether any of the arguments are TRUE, and returns TRUE or FALSE.',
    params: ['logical1', '[logical2]', '...'],
    minArgs: 1
  },
  XOR: {
    name: 'XOR',
    category: 'Logical',
    syntax: 'XOR(logical1, [logical2], ...)',
    description: 'Returns a logical Exclusive Or of all arguments.',
    params: ['logical1', '[logical2]', '...'],
    minArgs: 1
  },
  NOT: {
    name: 'NOT',
    category: 'Logical',
    syntax: 'NOT(logical)',
    description: 'Reverses the value of its argument. Changes FALSE to TRUE, or TRUE to FALSE.',
    params: ['logical'],
    minArgs: 1
  },
  ISBLANK: {
    name: 'ISBLANK',
    category: 'Logical',
    syntax: 'ISBLANK(value)',
    description: 'Returns TRUE if the referenced cell is empty.',
    params: ['value'],
    minArgs: 1
  },
  ISNUMBER: {
    name: 'ISNUMBER',
    category: 'Logical',
    syntax: 'ISNUMBER(value)',
    description: 'Returns TRUE if the value is a number.',
    params: ['value'],
    minArgs: 1
  },
  ISTEXT: {
    name: 'ISTEXT',
    category: 'Logical',
    syntax: 'ISTEXT(value)',
    description: 'Returns TRUE if the value is text.',
    params: ['value'],
    minArgs: 1
  },
  ISERROR: {
    name: 'ISERROR',
    category: 'Logical',
    syntax: 'ISERROR(value)',
    description: 'Returns TRUE if the value refers to any error value.',
    params: ['value'],
    minArgs: 1
  },
  TRUE: {
    name: 'TRUE',
    category: 'Logical',
    syntax: 'TRUE()',
    description: 'Returns the logical value TRUE.',
    params: [],
    minArgs: 0
  },
  FALSE: {
    name: 'FALSE',
    category: 'Logical',
    syntax: 'FALSE()',
    description: 'Returns the logical value FALSE.',
    params: [],
    minArgs: 0
  },

  // Lookup & Reference
  VLOOKUP: {
    name: 'VLOOKUP',
    category: 'Lookup',
    syntax: 'VLOOKUP(lookup_value, table_array, col_index_num, [range_lookup])',
    description: 'Looks for a value in the leftmost column of a table, and returns a value in the same row from a specified column.',
    params: ['lookup_value', 'table_array', 'col_index_num', '[range_lookup]'],
    minArgs: 3
  },
  HLOOKUP: {
    name: 'HLOOKUP',
    category: 'Lookup',
    syntax: 'HLOOKUP(lookup_value, table_array, row_index_num, [range_lookup])',
    description: 'Looks for a value in the top row of a table or array of values and returns the value in the same column for a specified row.',
    params: ['lookup_value', 'table_array', 'row_index_num', '[range_lookup]'],
    minArgs: 3
  },
  XLOOKUP: {
    name: 'XLOOKUP',
    category: 'Lookup',
    syntax: 'XLOOKUP(lookup_value, lookup_array, return_array, [if_not_found], [match_mode], [search_mode])',
    description: 'Searches a range or an array for a match and returns the corresponding item from a second range or array.',
    params: ['lookup_value', 'lookup_array', 'return_array', '[if_not_found]', '[match_mode]', '[search_mode]'],
    minArgs: 3
  },
  INDEX: {
    name: 'INDEX',
    category: 'Lookup',
    syntax: 'INDEX(array, row_num, [column_num])',
    description: 'Returns the value of a cell in a table based on the row and column numbers you specify.',
    params: ['array', 'row_num', '[column_num]'],
    minArgs: 2
  },
  MATCH: {
    name: 'MATCH',
    category: 'Lookup',
    syntax: 'MATCH(lookup_value, lookup_array, [match_type])',
    description: 'Returns the relative position of an item in an array that matches a specified value in a specified order.',
    params: ['lookup_value', 'lookup_array', '[match_type]'],
    minArgs: 2
  },
  CHOOSE: {
    name: 'CHOOSE',
    category: 'Lookup',
    syntax: 'CHOOSE(index_num, value1, [value2], ...)',
    description: 'Uses index_num to return a value from the list of value arguments.',
    params: ['index_num', 'value1', '[value2]', '...'],
    minArgs: 2
  },
  ROW: {
    name: 'ROW',
    category: 'Lookup',
    syntax: 'ROW([reference])',
    description: 'Returns the row number of a reference.',
    params: ['[reference]'],
    minArgs: 0
  },
  COLUMN: {
    name: 'COLUMN',
    category: 'Lookup',
    syntax: 'COLUMN([reference])',
    description: 'Returns the column number of the given cell reference.',
    params: ['[reference]'],
    minArgs: 0
  },
  ROWS: {
    name: 'ROWS',
    category: 'Lookup',
    syntax: 'ROWS(array)',
    description: 'Returns the number of rows in a reference or array.',
    params: ['array'],
    minArgs: 1
  },
  COLUMNS: {
    name: 'COLUMNS',
    category: 'Lookup',
    syntax: 'COLUMNS(array)',
    description: 'Returns the number of columns in a reference or array.',
    params: ['array'],
    minArgs: 1
  },
  UNIQUE: {
    name: 'UNIQUE',
    category: 'Lookup',
    syntax: 'UNIQUE(array, [by_col], [exactly_once])',
    description: 'Returns a list of unique values in a list or range.',
    params: ['array', '[by_col]', '[exactly_once]'],
    minArgs: 1
  },
  SORT: {
    name: 'SORT',
    category: 'Lookup',
    syntax: 'SORT(array, [sort_index], [sort_order], [by_col])',
    description: 'Sorts the contents of a range or array.',
    params: ['array', '[sort_index]', '[sort_order]', '[by_col]'],
    minArgs: 1
  },
  FILTER: {
    name: 'FILTER',
    category: 'Lookup',
    syntax: 'FILTER(array, include, [if_empty])',
    description: 'Filters a range of data based on criteria you define.',
    params: ['array', 'include', '[if_empty]'],
    minArgs: 2
  },

  // Text
  CONCAT: {
    name: 'CONCAT',
    category: 'Text',
    syntax: 'CONCAT(text1, [text2], ...)',
    description: 'Combines the text from multiple ranges and/or strings.',
    params: ['text1', '[text2]', '...'],
    minArgs: 1
  },
  CONCATENATE: {
    name: 'CONCATENATE',
    category: 'Text',
    syntax: 'CONCATENATE(text1, [text2], ...)',
    description: 'Joins several text strings into one text string.',
    params: ['text1', '[text2]', '...'],
    minArgs: 1
  },
  TEXTJOIN: {
    name: 'TEXTJOIN',
    category: 'Text',
    syntax: 'TEXTJOIN(delimiter, ignore_empty, text1, [text2], ...)',
    description: 'Combines text from multiple ranges/strings with a specified delimiter.',
    params: ['delimiter', 'ignore_empty', 'text1', '[text2]', '...'],
    minArgs: 3
  },
  LEFT: {
    name: 'LEFT',
    category: 'Text',
    syntax: 'LEFT(text, [num_chars])',
    description: 'Returns the specified number of characters from the start of a text string.',
    params: ['text', '[num_chars]'],
    minArgs: 1
  },
  RIGHT: {
    name: 'RIGHT',
    category: 'Text',
    syntax: 'RIGHT(text, [num_chars])',
    description: 'Returns the specified number of characters from the end of a text string.',
    params: ['text', '[num_chars]'],
    minArgs: 1
  },
  MID: {
    name: 'MID',
    category: 'Text',
    syntax: 'MID(text, start_num, num_chars)',
    description: 'Returns a specific number of characters from a text string, starting at the position you specify.',
    params: ['text', 'start_num', 'num_chars'],
    minArgs: 3
  },
  LEN: {
    name: 'LEN',
    category: 'Text',
    syntax: 'LEN(text)',
    description: 'Returns the number of characters in a text string.',
    params: ['text'],
    minArgs: 1
  },
  TRIM: {
    name: 'TRIM',
    category: 'Text',
    syntax: 'TRIM(text)',
    description: 'Removes all spaces from text except for single spaces between words.',
    params: ['text'],
    minArgs: 1
  },
  UPPER: {
    name: 'UPPER',
    category: 'Text',
    syntax: 'UPPER(text)',
    description: 'Converts all letters in a text string to uppercase.',
    params: ['text'],
    minArgs: 1
  },
  LOWER: {
    name: 'LOWER',
    category: 'Text',
    syntax: 'LOWER(text)',
    description: 'Converts all letters in a text string to lowercase.',
    params: ['text'],
    minArgs: 1
  },
  PROPER: {
    name: 'PROPER',
    category: 'Text',
    syntax: 'PROPER(text)',
    description: 'Capitalizes the first letter in each word of a text value.',
    params: ['text'],
    minArgs: 1
  },
  FIND: {
    name: 'FIND',
    category: 'Text',
    syntax: 'FIND(find_text, within_text, [start_num])',
    description: 'Locates one text string within a second text string (case-sensitive).',
    params: ['find_text', 'within_text', '[start_num]'],
    minArgs: 2
  },
  SEARCH: {
    name: 'SEARCH',
    category: 'Text',
    syntax: 'SEARCH(find_text, within_text, [start_num])',
    description: 'Locates one text string within a second text string (case-insensitive).',
    params: ['find_text', 'within_text', '[start_num]'],
    minArgs: 2
  },
  SUBSTITUTE: {
    name: 'SUBSTITUTE',
    category: 'Text',
    syntax: 'SUBSTITUTE(text, old_text, new_text, [instance_num])',
    description: 'Substitutes new_text for old_text in a text string.',
    params: ['text', 'old_text', 'new_text', '[instance_num]'],
    minArgs: 3
  },
  REPLACE: {
    name: 'REPLACE',
    category: 'Text',
    syntax: 'REPLACE(old_text, start_num, num_chars, new_text)',
    description: 'Replaces part of a text string, based on the number of characters you specify.',
    params: ['old_text', 'start_num', 'num_chars', 'new_text'],
    minArgs: 4
  },
  REPT: {
    name: 'REPT',
    category: 'Text',
    syntax: 'REPT(text, number_times)',
    description: 'Repeats text a given number of times.',
    params: ['text', 'number_times'],
    minArgs: 2
  },
  TEXT: {
    name: 'TEXT',
    category: 'Text',
    syntax: 'TEXT(value, format_text)',
    description: 'Converts a value to text in a specific number format.',
    params: ['value', 'format_text'],
    minArgs: 2
  },
  VALUE: {
    name: 'VALUE',
    category: 'Text',
    syntax: 'VALUE(text)',
    description: 'Converts a text string that represents a number to a number.',
    params: ['text'],
    minArgs: 1
  },
  EXACT: {
    name: 'EXACT',
    category: 'Text',
    syntax: 'EXACT(text1, text2)',
    description: 'Checks two text strings and returns TRUE if they are exactly the same.',
    params: ['text1', 'text2'],
    minArgs: 2
  },

  // Date & Time
  TODAY: {
    name: 'TODAY',
    category: 'Date',
    syntax: 'TODAY()',
    description: 'Returns the serial number of the current date.',
    params: [],
    minArgs: 0
  },
  NOW: {
    name: 'NOW',
    category: 'Date',
    syntax: 'NOW()',
    description: 'Returns the current date and time formatted as a date and time.',
    params: [],
    minArgs: 0
  },
  DATE: {
    name: 'DATE',
    category: 'Date',
    syntax: 'DATE(year, month, day)',
    description: 'Returns the sequential serial number that represents a particular date.',
    params: ['year', 'month', 'day'],
    minArgs: 3
  },
  TIME: {
    name: 'TIME',
    category: 'Date',
    syntax: 'TIME(hour, minute, second)',
    description: 'Returns the decimal number for a particular time.',
    params: ['hour', 'minute', 'second'],
    minArgs: 3
  },
  YEAR: {
    name: 'YEAR',
    category: 'Date',
    syntax: 'YEAR(serial_number)',
    description: 'Returns the year corresponding to a date (1900–9999).',
    params: ['serial_number'],
    minArgs: 1
  },
  MONTH: {
    name: 'MONTH',
    category: 'Date',
    syntax: 'MONTH(serial_number)',
    description: 'Returns the month of a date represented by a serial number (1 to 12).',
    params: ['serial_number'],
    minArgs: 1
  },
  DAY: {
    name: 'DAY',
    category: 'Date',
    syntax: 'DAY(serial_number)',
    description: 'Returns the day of the month, a number from 1 to 31.',
    params: ['serial_number'],
    minArgs: 1
  },
  HOUR: {
    name: 'HOUR',
    category: 'Date',
    syntax: 'HOUR(serial_number)',
    description: 'Returns the hour of a time value (0 to 23).',
    params: ['serial_number'],
    minArgs: 1
  },
  MINUTE: {
    name: 'MINUTE',
    category: 'Date',
    syntax: 'MINUTE(serial_number)',
    description: 'Returns the minutes of a time value (0 to 59).',
    params: ['serial_number'],
    minArgs: 1
  },
  SECOND: {
    name: 'SECOND',
    category: 'Date',
    syntax: 'SECOND(serial_number)',
    description: 'Returns the seconds of a time value (0 to 59).',
    params: ['serial_number'],
    minArgs: 1
  },
  DATEDIF: {
    name: 'DATEDIF',
    category: 'Date',
    syntax: 'DATEDIF(start_date, end_date, unit)',
    description: 'Calculates the number of days, months, or years between two dates.',
    params: ['start_date', 'end_date', 'unit'],
    minArgs: 3
  },
  DAYS: {
    name: 'DAYS',
    category: 'Date',
    syntax: 'DAYS(end_date, start_date)',
    description: 'Returns the number of days between two dates.',
    params: ['end_date', 'start_date'],
    minArgs: 2
  },
  EDATE: {
    name: 'EDATE',
    category: 'Date',
    syntax: 'EDATE(start_date, months)',
    description: 'Returns the serial number that represents the date that is the indicated number of months before or after a date.',
    params: ['start_date', 'months'],
    minArgs: 2
  },
  EOMONTH: {
    name: 'EOMONTH',
    category: 'Date',
    syntax: 'EOMONTH(start_date, months)',
    description: 'Returns the serial number for the last day of the month that is the indicated number of months before or after start_date.',
    params: ['start_date', 'months'],
    minArgs: 2
  },
  WEEKDAY: {
    name: 'WEEKDAY',
    category: 'Date',
    syntax: 'WEEKDAY(serial_number, [return_type])',
    description: 'Returns the day of the week corresponding to a date.',
    params: ['serial_number', '[return_type]'],
    minArgs: 1
  },
  WEEKNUM: {
    name: 'WEEKNUM',
    category: 'Date',
    syntax: 'WEEKNUM(serial_number, [return_type])',
    description: 'Returns the week number of a specific date.',
    params: ['serial_number', '[return_type]'],
    minArgs: 1
  },
  NETWORKDAYS: {
    name: 'NETWORKDAYS',
    category: 'Date',
    syntax: 'NETWORKDAYS(start_date, end_date, [holidays])',
    description: 'Returns the number of whole working days between start_date and end_date.',
    params: ['start_date', 'end_date', '[holidays]'],
    minArgs: 2
  },

  // Financial
  PMT: {
    name: 'PMT',
    category: 'Financial',
    syntax: 'PMT(rate, nper, pv, [fv], [type])',
    description: 'Calculates the payment for a loan based on constant payments and a constant interest rate.',
    params: ['rate', 'nper', 'pv', '[fv]', '[type]'],
    minArgs: 3
  },
  FV: {
    name: 'FV',
    category: 'Financial',
    syntax: 'FV(rate, nper, pmt, [pv], [type])',
    description: 'Calculates the future value of an investment based on a constant interest rate.',
    params: ['rate', 'nper', 'pmt', '[pv]', '[type]'],
    minArgs: 3
  },
  PV: {
    name: 'PV',
    category: 'Financial',
    syntax: 'PV(rate, nper, pmt, [fv], [type])',
    description: 'Calculates the present value of a loan or an investment.',
    params: ['rate', 'nper', 'pmt', '[fv]', '[type]'],
    minArgs: 3
  },
  RATE: {
    name: 'RATE',
    category: 'Financial',
    syntax: 'RATE(nper, pmt, pv, [fv], [type], [guess])',
    description: 'Returns the interest rate per period of an annuity.',
    params: ['nper', 'pmt', 'pv', '[fv]', '[type]', '[guess]'],
    minArgs: 3
  },
  NPER: {
    name: 'NPER',
    category: 'Financial',
    syntax: 'NPER(rate, pmt, pv, [fv], [type])',
    description: 'Returns the number of periods for an investment based on periodic, constant payments.',
    params: ['rate', 'pmt', 'pv', '[fv]', '[type]'],
    minArgs: 3
  },
  NPV: {
    name: 'NPV',
    category: 'Financial',
    syntax: 'NPV(rate, value1, [value2], ...)',
    description: 'Calculates the net present value of an investment by using a discount rate and future payments.',
    params: ['rate', 'value1', '[value2]', '...'],
    minArgs: 2
  },
  IRR: {
    name: 'IRR',
    category: 'Financial',
    syntax: 'IRR(values, [guess])',
    description: 'Returns the internal rate of return for a series of cash flows.',
    params: ['values', '[guess]'],
    minArgs: 1
  }
};

export const FUNCTION_NAMES = Object.keys(FUNCTION_DEFINITIONS).sort();
